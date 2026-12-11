import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const origin=process.env.APP_ORIGIN||'http://localhost:4173';
const report=process.env.TEST_RESULTS||'test-results';
await mkdir(report,{recursive:true});
const creds=JSON.parse(await readFile(resolve(process.env.DEMO_CREDENTIALS||'.local/demo-accounts.json'),'utf8'));
const profile=await mkdtemp(join(tmpdir(),'garbiati-chrome-'));
const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome=spawn(process.env.CHROMIUM_BIN||(process.platform==='darwin'&&existsSync(macChrome)?macChrome:'chromium'),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let logs='';chrome.stderr.on('data',x=>logs=(logs+x).slice(-4000));
let ws;let browser;const result={origin,checks:[],failure:null};
function check(name,fn){return Promise.resolve().then(fn).then(v=>{result.checks.push({name,status:'passed'});console.log('PASS',name);return v;},e=>{result.checks.push({name,status:'failed'});throw e;});}
async function poll(fn,ms=10000){const finish=Date.now()+ms;let last;while(Date.now()<finish){try{const r=await fn();if(r)return r;}catch(e){last=e;}await sleep(75);}throw Error('Timed out'+(last?': '+last.message:''));}
try{
 const file=await poll(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),12000);
 const [port,path]=file.trim().split('\n');ws=new WebSocket('ws://127.0.0.1:'+port+path);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let seq=0;const pending=new Map();const listeners=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(!m.id){listeners.get(m.sessionId+' '+m.method)?.(m.params);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p[1](Error(m.error.message)):p[0](m.result);};
 browser=(method,params={},sessionId)=>new Promise((r,j)=>{const id=++seq;pending.set(id,[r,j]);ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 async function open(useContext,at=origin){const browserContextId=useContext||(await browser('Target.createBrowserContext')).browserContextId;const {targetId}=await browser('Target.createTarget',{url:'about:blank',browserContextId,width:1184,height:748});const {sessionId}=await browser('Target.attachToTarget',{targetId,flatten:true});const call=(m,p)=>browser(m,p,sessionId);
  await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:1184,height:748,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:at});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
  async function until(str){try{return await poll(()=>evaluate(str));}catch(e){let peek='';try{peek=(await evaluate('document.body?.innerText || ""')).slice(0,550);}catch{}throw Error(str+' — '+e.message+'; screen: '+peek);}}
  const on=(event,handler)=>{const key=sessionId+' '+event;if(handler)listeners.set(key,handler);else listeners.delete(key);};
  return {evaluate,until,call,browserContextId,on};}
 const [A,B,A2,C]=await check('Four isolated browser sessions',()=>Promise.all(Array.from({length:4},()=>open())));
 async function sign(page,name,password=creds[name]){await page.until('!!document.querySelector("form input[name=password]")');await page.evaluate('('+((u,p)=>{
   function edit(n,value){const input=document.querySelector(n);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}
   edit('input[name=username]',u);edit('input[name=password]',p);document.querySelector('form button[type=submit]').click();
 }).toString()+')('+JSON.stringify(name)+','+JSON.stringify(password)+')');}
 function buttons(label){return 'Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes('+JSON.stringify(label)+'))';}
 async function person(page,name){const find=buttons(name+'Online');await page.until('!!('+find+')');await page.evaluate(find+'.click()');await page.until('document.querySelector(".partner h1")?.textContent==='+JSON.stringify(name));await page.until('!!document.querySelector("input[aria-label=Message]")');}
 async function send(page,value){await page.evaluate('('+((p)=>{const i=document.querySelector('input[aria-label=Message]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,p);i.dispatchEvent(new Event('input',{bubbles:true}));}).toString()+')('+JSON.stringify(value)+')');const btn='document.querySelector(".composer button")';await page.until(btn+'?.disabled===false');await page.evaluate(btn+'.click()');}
 const has=(txt)=>'Array.from(document.querySelectorAll(".bubble")).some(x=>x.textContent==='+JSON.stringify(txt)+')';
 const once=(txt)=>'Array.from(document.querySelectorAll(".bubble")).filter(x=>x.textContent==='+JSON.stringify(txt)+').length===1';
 await check('Invalid sign-in does not disclose the account',async()=>{await sign(C,'someone-not-a-fixture','wrong');await C.until('document.body.innerText.includes("Invalid username or password")');});
 await check('Three accounts log in and presence appears',async()=>{await Promise.all([sign(A,'alessandro'),sign(A2,'alessandro'),sign(B,'bruno'),sign(C,'cristiano')]);await A.until('document.body.innerText.includes("Bruno")');await B.until('document.body.innerText.includes("Alessandro")');await C.until('document.body.innerText.includes("Bruno")');});
 await check('Alessandro and Bruno open the same private conversation',()=>Promise.all([person(A,'Bruno'),person(A2,'Bruno'),person(B,'Alessandro')]));
 const text='PR1 witness '+new Date().toISOString();
 await check('Bruno sends; both Alessandro sessions receive one copy',async()=>{await send(B,text);await Promise.all([A.until(once(text)),A2.until(once(text)),B.until(once(text))]);await B.until('Array.from(document.querySelectorAll(".stamp")).some(x=>x.textContent.includes("Delivered"))');});
 await check('The preview contains the locally served artwork and both typefaces',async()=>{
  const ok=await A.evaluate('(async()=>{await document.fonts.ready; const types=Array.from(document.fonts).filter(f=>f.status==="loaded").map(f=>f.family); const src=await fetch("/assets/gothic-arch.webp"); const im=await createImageBitmap(await src.blob());return types.includes("Cinzel")&&types.includes("Inter")&&im.width>1000;})()');assert.equal(ok,true);
 });
 await A.until('!document.body.innerText.includes("Loading messages")');
 const firstShot=await A.call('Page.captureScreenshot',{format:'png'});await writeFile(join(report,'browser-evidence.png'),Buffer.from(firstShot.data,'base64'));
 const emptyShot=await C.call('Page.captureScreenshot',{format:'png'});await writeFile(join(report,'third-session.png'),Buffer.from(emptyShot.data,'base64'));
 const delivered=await B.call('Page.captureScreenshot',{format:'png'});await writeFile(join(report,'sender-delivered.png'),Buffer.from(delivered.data,'base64'));
 await check('A socket message arriving during history load survives the merge once',async()=>{
  await A.call('Fetch.enable',{patterns:[{urlPattern:origin+'/api/conversations/*/messages',requestStage:'Request'}]});
  let pause;const paused=new Promise(r=>A.on('Fetch.requestPaused',x=>{pause=x;r(x);}));
  try{
   await A.evaluate(buttons('BrunoOnline')+'.click()');
   await Promise.race([paused,sleep(8000).then(()=>{throw Error('History request did not pause');})]);
   const racing='During history fetch '+text;await send(B,racing);await A.until(once(racing));
   await A.call('Fetch.continueRequest',{requestId:pause.requestId});pause=null;
   await A.until('!document.body.innerText.includes("Loading messages")');await A.until(once(racing));
  }finally{if(pause)await A.call('Fetch.continueRequest',{requestId:pause.requestId}).catch(()=>{});await A.call('Fetch.disable');A.on('Fetch.requestPaused');}
 });
 await check('Offline keeps draft, disables send and does not automatically submit',async()=>{
  const saved='Keep this draft '+text;
  await A.evaluate('('+((p)=>{const i=document.querySelector('input[aria-label=Message]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,p);i.dispatchEvent(new Event('input',{bubbles:true}));}).toString()+')('+JSON.stringify(saved)+')');
  const network={latency:0,downloadThroughput:-1,uploadThroughput:-1};
  await A.call('Network.enable');await A.call('Network.emulateNetworkConditions',{offline:true,...network});
  await A.until('document.querySelector(".composer button")?.disabled===true');
  assert.equal(await A.evaluate('document.querySelector("input[aria-label=Message]").value'),saved);
  await A.call('Network.emulateNetworkConditions',{offline:false,...network});
  await A.until('document.querySelector(".composer button")?.disabled===false');
  assert.equal(await B.evaluate(has(saved)),false);
  assert.equal(await A.evaluate('document.querySelector("input[aria-label=Message]").value'),saved);
 });
 const convo=await A.evaluate('(async()=> (await (await fetch("/api/conversations")).json()).conversations.find(x=>x.name==="Bruno").id)()');
 await check('Cristiano is denied the HTTP history and cannot subscribe to the message',async()=>{
  const deny=await C.evaluate('fetch("/api/conversations/'+convo+'/messages").then(r=>r.status)');assert.equal(deny,404);assert.equal(await C.evaluate(has(text)),false);
  const id=await A.evaluate('Array.from(document.querySelectorAll("[data-message-id]")).find(x=>x.querySelector(".bubble").textContent==='+JSON.stringify(text)+').dataset.messageId');
  const a=await C.evaluate('new Promise((r,j)=>{const x=io({transports:["websocket"]});x.on("connect",()=>x.timeout(4000).emit("message:received",{messageId:'+JSON.stringify(id)+'},(e,v)=>{x.disconnect();e?j(e):r(v)}));})');assert.equal(a.ok,false);
 });
 await check('Reload preserves the message once in PostgreSQL history',async()=>{await A.call('Page.reload');await person(A,'Bruno');await A.until(once(text));});
 await check('Concurrent re-send keeps one ID and prevents text replacement',async()=>{
  const outcome=await B.evaluate('new Promise((r,j)=>{const x=io({transports:["websocket"]});const p={conversationId:'+JSON.stringify(convo)+',sendId:crypto.randomUUID(),text:'+JSON.stringify('Idempotency '+text)+'};const send=p=>new Promise((resolve,reject)=>x.timeout(4500).emit("message:send",p,(e,d)=>e?reject(e):resolve(d)));x.on("connect",async()=>{try{const [a,b]=await Promise.all([send(p),send(p)]);const c=await send({...p,text:"not the original"});x.disconnect();r([a,b,c]);}catch(e){j(e)}});})');
  assert.equal(outcome[0].ok,true);assert.equal(outcome[0].message.id,outcome[1].message.id);assert.equal(outcome[2].ok,false);assert.equal(outcome[2].code,'CONFLICT');
 });
 await check('All three private pairs can exchange messages both ways',async()=>{
  async function pair(left,right,leftPeer,rightPeer){await Promise.all([person(left,leftPeer),person(right,rightPeer)]);const m1=leftPeer+' '+text,m2=rightPeer+' reply '+text;await send(left,m1);await right.until(has(m1));await send(right,m2);await left.until(has(m2));}
  await pair(A,C,'Cristiano','Alessandro');await pair(B,C,'Cristiano','Bruno');await pair(A,B,'Bruno','Alessandro');
 });
 await check('No session means no socket connection',async()=>{
  const u=await open();
  await u.until('typeof io === "function"');
  const result=await u.evaluate('new Promise(r=>{const c=io({transports:["websocket"],reconnection:false});c.on("connect",()=>{c.close();r("connected")});c.on("connect_error",()=>{c.close();r("denied")});setTimeout(()=>r("timeout"),5000);})');
  assert.equal(result,'denied');
 });
 await check('A different browser origin cannot open a socket, even with a session',async()=>{
  const fixture=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><script src="'+origin+'/socket.io/socket.io.js"></script>');});
  await new Promise((ok,bad)=>{fixture.once('error',bad);fixture.listen(0,'127.0.0.1',ok);});
  try{
   const v=await open(A.browserContextId,'http://localhost:'+fixture.address().port);
   await v.until('typeof io === "function"');
   const cookies=await v.call('Network.getCookies',{urls:[origin]});assert.ok(cookies.cookies.some(c=>c.name==='garbiati_session'));
   const got=await v.evaluate('new Promise(r=>{const c=io('+JSON.stringify(origin)+',{transports:["websocket"],reconnection:false});c.on("connect",()=>{c.close();r("connected")});c.on("connect_error",()=>{c.close();r("denied")});setTimeout(()=>r("timeout"),4500);})');
   assert.equal(got,'denied');
  }finally{await new Promise(r=>fixture.close(r));}
 });
 await person(A,'Bruno');
 await check('Sign-out does not terminate the other browser profile',async()=>{await A.evaluate(buttons('Sign out')+'.click()');await A.until('!!document.querySelector("input[name=password]")');await A2.until('document.body.innerText.includes("Signed in")');});
}catch(e){result.failure=e.message;console.error(e.message);if(!ws)console.error(logs);process.exitCode=1;}
finally{await writeFile(join(report,'browser-report.json'),JSON.stringify(result,null,2)+'\n');try{await browser?.('Browser.close');}catch{}ws?.close();chrome.kill();await rm(profile,{force:true,recursive:true}).catch(()=>{});}
