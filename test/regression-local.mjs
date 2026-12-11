import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {query,arg} from '../db.ts';
import {digest,readCookie} from '../auth.ts';
const origin=process.env.APP_ORIGIN||'http://localhost:4173';
const report=process.env.TEST_RESULTS||'test-results';
if(process.env.GARBIATI_ISOLATED_TEST_DB!=='1'||process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='55439'||origin!=='http://localhost:4173')throw Error('This test needs a disposable local PostgreSQL instance');
const creds=JSON.parse(await readFile(process.env.DEMO_CREDENTIALS,'utf8'));
await mkdir(report,{recursive:true});
const fixture=join(report,'regression-fixture.json');
const summaries=join(report,'regression-report.json');
const before=process.argv[2]==='before';
const checks=before?[]:JSON.parse(await readFile(summaries,'utf8')).checks;
const run=async(name,fn)=>{try{const d=await fn();checks.push({name,status:'passed',...d});console.log('PASS',name);}catch(e){checks.push({name,status:'failed',detail:e.message});throw e;}finally{await writeFile(summaries,JSON.stringify({checks},null,2)+'\n');}};
const api=(path,{cookie,method='GET',body}={})=>fetch(origin+'/api/'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
async function login(username){const r=await api('session',{method:'POST',body:{username,password:creds[username]}});assert.equal(r.status,200);return{cookie:r.headers.get('set-cookie').split(';')[0],user:(await r.json()).user};}
const a=await login('alessandro');
if(before){
 const b=await login('bruno');
 const c=await api('conversations/direct',{cookie:a.cookie,method:'POST',body:{recipientId:b.user.id}});assert.equal(c.status,200);
 const {id}=await c.json();
 const total=await query("with x as (insert into messages(conversation_id,author_id,send_id,body,created_at) select "+arg(1)+"::uuid,"+arg(2)+"::uuid,gen_random_uuid(),'Pagination fixture '||n,clock_timestamp()+n*interval '1 millisecond' from generate_series(1,45)n returning id) select count(*)::int from x",id,a.user.id);assert.equal(total,45);
 async function get(cursor){const r=await api('conversations/'+id+'/messages'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cookie:a.cookie});assert.equal(r.status,200);return r.json();}
 await run('History returns 10 + 30 + remainder with a stable cursor',async()=>{
  const x=await get();assert.equal(x.messages.length,10);assert.ok(x.nextCursor);
  const y=await get(x.nextCursor);assert.equal(y.messages.length,30);assert.ok(y.nextCursor);
  const z=await get(y.nextCursor);assert.equal(z.nextCursor,null);
  const keys=[...x.messages,...y.messages,...z.messages].map(m=>m.id);assert.equal(new Set(keys).size,keys.length);
  assert.ok(z.messages.at(-1).createdAt<=y.messages[0].createdAt&&y.messages.at(-1).createdAt<=x.messages[0].createdAt);
  const accounts=await query('select json_agg(id order by id) from users');
  await writeFile(fixture,JSON.stringify({id,firstId:x.messages.at(-1).id,count:keys.length,accounts},null,2));
  return {pages:[10,30,z.messages.length],unique:keys.length};
 });
 await run('Expired session is rejected for session lookup and history',async()=>{
  const dead=digest(readCookie(a.cookie));
  await query("with x as (update sessions set expires_at=clock_timestamp()-interval '1 second' where token_hash="+arg(1)+" returning user_id) select count(*)::int from x",dead);
  assert.equal((await api('session',{cookie:a.cookie})).status,401);
  assert.equal((await api('conversations/'+id+'/messages',{cookie:a.cookie})).status,401);
  assert.equal((await api('session',{cookie:b.cookie})).status,200);
  return {independentSessionStillValid:true};
 });
}else{
 const {id,firstId,count,accounts}=JSON.parse(await readFile(fixture,'utf8'));
 await run('Process restart and repeated setup preserve accounts and messages',async()=>{
  const r=await api('conversations/'+id+'/messages',{cookie:a.cookie});assert.equal(r.status,200);
  assert.equal((await r.json()).messages.at(-1).id,firstId);
  const n=await query("select count(*)::int from messages where conversation_id="+arg(1)+"::uuid",id);assert.equal(n,count);
  assert.deepEqual(await query('select json_agg(id order by id) from users'),accounts);
  return {rowsAfterRestart:n,accountsAfterRestart:accounts.length};
 });
}
