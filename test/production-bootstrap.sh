#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
project="firelink-alpha-$(basename "$tmp" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
origin=https://garbiati-chat-prod-123456.us-central1.run.app
owner=shrine-keeper
dc(){ docker compose -f compose.yaml -f "$tmp/proof.yml" -p "$project" "$@"; }
trap 'dc down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
umask 077
openssl rand -hex 32 > "$tmp/owner"
export PROOF_PASSWORD_FILE="$tmp/owner" PROOF_ORIGIN="$origin" PROOF_OWNER="$owner"
cat > "$tmp/proof.yml" <<YML
services:
  app:
    ports: !override
      - '127.0.0.1::4173'
    environment:
      APP_ORIGIN: $origin
      FARILINK_RELEASE_CHANNEL: Production
      FARILINK_BUILD_VERSION: 0.1.0
      FARILINK_INVITE_ISSUER: $owner
YML
dc build app
dc up -d --wait db
bootstrap(){ dc run --rm -T --no-deps -e FIRELINK_PROD_BOOTSTRAP_PASSWORD_FILE=/tmp/owner app sh -ec 'umask 077; cat > /tmp/owner; export PGPASSWORD="$(cat /run/demo-secret/password)"; node setup.ts' < "$1"; }
bootstrap "$tmp/owner"
bootstrap "$tmp/owner"
openssl rand -hex 32 > "$tmp/wrong"
if bootstrap "$tmp/wrong" > "$tmp/wrong.log" 2>&1; then echo 'Unexpected bootstrap success with changed credential'; exit 1; fi
grep -q 'Owner already exists with another credential' "$tmp/wrong.log"
test "$(dc exec -T db psql -U garbiati -d garbiati -qAtc 'select username from users order by username')" = "$owner"
echo 'PASS first and only configured owner, idempotent bootstrap and no password overwrite'
dc up -d --wait app
PROOF_BASE="http://$(dc port app 4173)" node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const {PROOF_ORIGIN:origin,PROOF_BASE:base,PROOF_OWNER:username}=process.env;
const password=(await readFile(process.env.PROOF_PASSWORD_FILE,'utf8')).trim();
const call=(path,body,sid)=>fetch(base+path,{method:'POST',headers:{origin,'content-type':'application/json',...(sid?{cookie:sid}:{})},body:JSON.stringify(body)});
assert.equal(await fetch(base+'/api/health').then(r=>r.json()).then(j=>j.ready),true);
assert.match(await fetch(base).then(r=>r.text()),/0[.]1[.]0 · Production/);
const guestCredential=randomBytes(24).toString('base64url');
const newAccount={username:'proof-guest',password:guestCredential,confirmPassword:guestCredential};
assert.equal((await call('/api/accounts',newAccount)).status,400);
const owner=await call('/api/session',{username,password});assert.equal(owner.status,200);
assert.equal((await owner.json()).canInvite,true);
assert.match(owner.headers.get('set-cookie'),/; Secure/);
const invite=await call('/api/invitations',{},owner.headers.get('set-cookie').split(';')[0]);assert.equal(invite.status,201);
const link=new URL((await invite.json()).url);assert.equal(link.origin,origin);
const inviteToken=link.hash.slice(8);
const guest=await call('/api/accounts',{...newAccount,inviteToken});assert.equal(guest.status,201);
assert.equal((await guest.json()).canInvite,false);
assert.equal((await call('/api/invitations',{},guest.headers.get('set-cookie').split(';')[0])).status,403);
assert.equal((await call('/api/accounts',{...newAccount,username:'proof-other',inviteToken})).status,400);
console.log('PASS invite-only signup, one use, guest cannot invite, Secure cookie and version label');
JS
