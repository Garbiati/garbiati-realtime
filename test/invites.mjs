import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const base=new URL(process.env.INVITE_TEST_BASE??'http://127.0.0.1:4192');
const origin=process.env.INVITE_TEST_ORIGIN??'https://garbiati-chat-hml-123456.us-central1.run.app';
assert.ok(['localhost','127.0.0.1'].includes(base.hostname),'Use only an isolated loopback test stack.');
const credentials=JSON.parse(await readFile(process.env.DEMO_CREDENTIALS,'utf8'));
async function request(route,method='GET',body,cookie){
 const r=await fetch(new URL('/api/'+route,base),{method,headers:{origin,...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],secure:r.headers.get('set-cookie')?.includes('; Secure'),cache:r.headers.get('cache-control')};
}
const login=username=>request('session','POST',{username,password:credentials[username]});
const issue=cookie=>request('invitations','POST',undefined,cookie);
const account=(username,inviteToken)=>request('accounts','POST',{username,password:'synthetic-invite-proof',confirmPassword:'synthetic-invite-proof',...(inviteToken?{inviteToken}:{})});
const [owner,other]=await Promise.all([login('alessandro'),login('bruno')]);
assert.equal(owner.status,200);assert.equal(owner.body.canInvite,true);assert.equal(owner.secure,true);
assert.equal(other.status,200);assert.equal(other.body.canInvite,false);
assert.equal((await issue()).status,401);
assert.equal((await issue(other.cookie)).status,403);
assert.equal((await account('unenrolled')).status,400);
console.log('PASS closed signup; only the designated signed-in issuer can create invitations');
const made=await issue(owner.cookie);
assert.equal(made.status,201);assert.equal(made.cache,'no-store');
const link=new URL(made.body.url);assert.equal(link.origin,origin);assert.equal(link.search,'');
const token=link.hash.slice(8);assert.match(token,/^[A-Za-z0-9_-]{43}$/);
const ttl=Date.parse(made.body.expiresAt)-Date.now();assert(ttl>86_300_000&&ttl<86_500_000);
assert.equal((await account('bruno',token)).status,409);
const two=await Promise.all([account('invite-proof-alpha',token),account('invite-proof-bravo',token)]);
assert.deepEqual(two.map(r=>r.status).sort(),[201,400]);
const created=two.find(r=>r.status===201);assert.equal(created.secure,true);assert.equal(created.body.canInvite,false);
assert.match(created.body.user.avatarId,/^(scout|smith|healer|scholar|warden|minstrel)$/);
assert.equal((await account('invite-proof-replay',token)).status,400);
console.log('PASS 24-hour private link, no consumption on name conflict, exactly one parallel redemption and no replay');
const quota=await Promise.all(Array.from({length:5},()=>issue(owner.cookie)));
assert.deepEqual(quota.map(r=>r.status).sort(),[201,201,201,201,429]);
console.log('PASS persistent issuer quota under parallel requests');
