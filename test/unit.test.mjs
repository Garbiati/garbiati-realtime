import {releaseBadge} from '../backend/release.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,validPassword,digest,opaque,readCookie,cookie} from '../auth.ts';
test('fixture passwords are salted and verified',async()=>{const a=await hashPassword('fixture only'),b=await hashPassword('fixture only');assert.notEqual(a,b);assert.equal(await validPassword('fixture only',a),true);assert.equal(await validPassword('wrong',a),false);assert.equal(await validPassword('wrong',null),false);});
test('an opaque session marker is HttpOnly and same-site',()=>{const t=opaque();assert.equal(readCookie(cookie(t)),t);assert.notEqual(digest(t),t);assert.match(cookie(t),/HttpOnly; SameSite=Strict; Max-Age=28800/);});

test('hosted HTTPS session and logout cookies are Secure',()=>{assert.match(cookie('demo',undefined,true),/; Secure$/);assert.match(cookie('',0,true),/Max-Age=0; Secure$/);assert.doesNotMatch(cookie('demo'),/; Secure/);});

test('Version labels identify a release attempt and reject malformed runtime metadata',()=>{
 const origin='https://example.test';
 assert.equal(releaseBadge('0.1.18.1','HML',origin),'0.1.18.1 · HML');
 assert.equal(releaseBadge('0.1.18.2','HML',origin),'0.1.18.2 · HML');
 assert.equal(releaseBadge('0.1.19.1','Production',origin),'0.1.19.1 · Production');
 assert.equal(releaseBadge('0.1.0.1','HML',origin),'');
 assert.equal(releaseBadge('0.1.18.1"><script>','HML',origin),'');
 assert.equal(releaseBadge('0.1.18.1','staging',origin),'');
 assert.equal(releaseBadge(undefined,undefined,'http://localhost:4173'),'Local build');
});
