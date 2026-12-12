import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,validPassword,digest,opaque,readCookie,cookie} from '../auth.ts';
test('fixture passwords are salted and verified',async()=>{const a=await hashPassword('fixture only'),b=await hashPassword('fixture only');assert.notEqual(a,b);assert.equal(await validPassword('fixture only',a),true);assert.equal(await validPassword('wrong',a),false);assert.equal(await validPassword('wrong',null),false);});
test('an opaque session marker is HttpOnly and same-site',()=>{const t=opaque();assert.equal(readCookie(cookie(t)),t);assert.notEqual(digest(t),t);assert.match(cookie(t),/HttpOnly; SameSite=Strict; Max-Age=28800/);});

test('hosted HTTPS session and logout cookies are Secure',()=>{assert.match(cookie('demo',undefined,true),/; Secure$/);assert.match(cookie('',0,true),/Max-Age=0; Secure$/);assert.doesNotMatch(cookie('demo'),/; Secure/);});
