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
const signupOnly=process.argv.includes('--signup-only');
const creds=signupOnly?null:JSON.parse(await readFile(resolve(process.env.DEMO_CREDENTIALS||'.local/demo-accounts.json'),'utf8'));
const profile=await mkdtemp(join(tmpdir(),'garbiati-chrome-'));
const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome=spawn(process.env.CHROMIUM_BIN||(process.platform==='darwin'&&existsSync(macChrome)?macChrome:'chromium'),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let logs='';chrome.stderr.on('data',x=>logs=(logs+x).slice(-4000));
let ws;let browser;const result={origin,checks:[],failure:null};
function check(name,fn){return Promise.resolve().then(fn).then(v=>{result.checks.push({name,status:'passed'});console.log('PASS',name);return v;},e=>{result.checks.push({name,status:'failed'});throw e;});}
async function poll(fn,ms=10000){const finish=Date.now()+ms;let last;while(Date.now()<finish){try{const r=await fn();if(r)return r;}catch(e){last=e;}await sleep(75);}throw Error('Timed out'+(last?': '+last.message:''));}
try{
 const file=await poll(()=>readFile(join(profile,'DevToolsActivePort'),'utf8'),45000);
 const [port,path]=file.trim().split('\n');ws=new WebSocket('ws://127.0.0.1:'+port+path);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let seq=0;const pending=new Map();const listeners=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(!m.id){listeners.get(m.sessionId+' '+m.method)?.(m.params);return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p[1](Error(m.error.message)):p[0](m.result);};
 browser=(method,params={},sessionId)=>new Promise((r,j)=>{const id=++seq;pending.set(id,[r,j]);ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 async function open(useContext,at=origin){const browserContextId=useContext||(await browser('Target.createBrowserContext')).browserContextId;const {targetId}=await browser('Target.createTarget',{url:'about:blank',browserContextId});const {sessionId}=await browser('Target.attachToTarget',{targetId,flatten:true});const call=(m,p)=>browser(m,p,sessionId);
  await call('Page.enable');await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.chimeStarts=0; if(window.OscillatorNode){const prior=OscillatorNode.prototype.start; OscillatorNode.prototype.start=function(...args){window.chimeStarts++;return prior.apply(this,args);};}'});await call('Emulation.setDeviceMetricsOverride',{width:1184,height:748,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:at});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
  async function until(str){try{return await poll(()=>evaluate(str));}catch(e){let peek='';try{peek=(await evaluate('document.body?.innerText || ""')).slice(0,550);}catch{}throw Error(str+' — '+e.message+'; screen: '+peek);}}
  const on=(event,handler)=>{const key=sessionId+' '+event;if(handler)listeners.set(key,handler);else listeners.delete(key);};
  return {evaluate,until,call,browserContextId,on};}
 if(signupOnly){
  const page=await open();
  await check('Firelink sign-in branding is consistent on desktop and mobile',async()=>{
   await page.until('!!document.querySelector(".login-card")');
   for(const width of [1184,390]){
    await page.call('Emulation.setDeviceMetricsOverride',{width,height:780,deviceScaleFactor:1,mobile:width===390});
    assert.equal(await page.evaluate('document.title'),'Firelink Community');
    assert.equal(await page.evaluate('document.querySelector(".login-wordmark").innerText'),'Firelink Community');
    assert.equal(await page.evaluate('document.querySelector(".login-wordmark").getBoundingClientRect().width>0'),true);
    assert.equal(await page.evaluate('/Local Demo|Garbiati Realtime/i.test(document.body.innerText) || !!document.querySelector(".login .sigil, .login .seal")'),false);
   }
   await page.call('Emulation.setDeviceMetricsOverride',{width:1184,height:748,deviceScaleFactor:1,mobile:false});
  });
  const name='Signup '+Date.now().toString(36), password='123456';
  const form=(field,value,tab=page)=>tab.evaluate('('+((n,v)=>{
   const input=document.querySelector('input[name="'+n+'"]');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,v);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  }).toString()+')('+JSON.stringify(field)+','+JSON.stringify(value)+')');
  const flip=(field)=>page.evaluate('document.querySelector('+JSON.stringify('button[data-password-field="'+field+'"]')+').click()');
  const read=async()=>await page.evaluate('Array.from(document.querySelectorAll("input[name=password], input[name=confirmPassword]")).map(x=>[x.type,x.value])');
  const submit=()=>page.evaluate('document.querySelector(".login-card button[type=submit]").click()');
  const alert=(value)=>page.until('document.querySelector("[role=alert]")?.textContent.includes('+JSON.stringify(value)+')');
  await check('Signup form starts with both password fields hidden',async()=>{
   await page.until('!!document.querySelector("button.signup-link")');
   await page.evaluate('document.querySelector("button.signup-link").click()');
   await page.until('!!document.querySelector("input[name=confirmPassword]")');
   await form('username',name);await form('password',password);await form('confirmPassword',password);
   assert.deepEqual(await read(),[['password',password],['password',password]]);
  });
  await check('Password controls are independent and preserve the input',async()=>{
   await flip('password');assert.deepEqual(await read(),[['text',password],['password',password]]);
   await flip('confirmPassword');assert.deepEqual(await read(),[['text',password],['text',password]]);
   await flip('password');assert.deepEqual(await read(),[['password',password],['text',password]]);
   await flip('confirmPassword');assert.deepEqual(await read(),[['password',password],['password',password]]);
  });
  await check('Short password and mismatched confirmation leave the visitor signed out',async()=>{
   await form('password','12345');await form('confirmPassword','12345');await submit();await alert('at least 6');
   await form('password',password);await form('confirmPassword','123457');await submit();await alert('Passwords do not match');
   assert.equal(await page.evaluate('fetch("/api/session").then(r=>r.status)'),401);
   assert.deepEqual(await read(),[['password',password],['password','123457']]);
  });
  await check('A six-character numeric password registers and immediately opens the chat',async()=>{
   await form('confirmPassword',password);await submit();
   await page.until('document.querySelector(".identity")?.textContent.includes('+JSON.stringify(name)+')');
   await page.until('document.querySelector(".identity")?.textContent.includes("Signed in")');
   assert.equal(await page.evaluate('document.querySelector(".sidebar-wordmark .wordmark-name").textContent'),'Firelink Community');
   assert.equal(await page.evaluate('fetch("/api/session").then(r=>r.status)'),200);
  });
  await check('Profile rejects invalid choices and saves only the authenticated account’s avatar',async()=>{
   const endpoint='/api/profile/avatar';
   const status=body=>page.evaluate('fetch('+JSON.stringify(endpoint)+',{method:"PATCH",headers:{"Content-Type":"application/json"},body:'+JSON.stringify(JSON.stringify(body))+'}).then(r=>r.status)');
   const current=()=>page.evaluate('fetch("/api/session").then(r=>r.json()).then(b=>b.user.avatarId)');
   const before=await current();assert.match(before,/^(scout|smith|healer|scholar|warden|minstrel)$/);
   const next=before==='warden'?'healer':'warden';
   assert.equal(await status({avatarId:'missing'}),400);
   assert.equal(await status({avatarId:next,userId:'not-the-viewer'}),400);
   assert.equal(await current(),before);
   const choose=()=>page.evaluate('document.querySelector(".change-avatar").click()');
   const pick=()=>page.evaluate('document.querySelector('+JSON.stringify('input[name=avatarId][value='+next+']')+').click()');
   await choose();await page.until('document.querySelector(".avatar-dialog")?.open && document.querySelectorAll(".avatar-option").length===6');
   await pick();await page.evaluate('document.querySelector(".avatar-actions button[type=button]").click()');
   assert.equal(await current(),before);
   await choose();await page.until('document.querySelector(".avatar-dialog")?.open');await pick();
   await page.evaluate('document.querySelector(".avatar-actions button[type=submit]").click()');
   await page.until('!document.querySelector(".avatar-dialog")');
   assert.equal(await current(),next);
   await page.call('Page.reload');
   await page.until('document.querySelector(".identity img")?.getAttribute("src").includes('+JSON.stringify(next)+')');
   await page.until('document.querySelector(".shrine img")?.naturalWidth>0');
   const cached=await page.evaluate('fetch(document.querySelector(".shrine img").currentSrc).then(r=>r.headers.get("cache-control"))');
   assert.match(cached,/immutable/);
  });
  await check('Wrong password gives a generic login error; the registered password signs in',async()=>{
   await page.evaluate('Array.from(document.querySelectorAll("button")).find(x=>x.textContent==="Sign out").click()');
   await page.until('!!document.querySelector("input[name=username]")');
   await form('username',name);await form('password','wrong1');await submit();await alert('Invalid username or password');
   await form('password',password);await submit();
   await page.until('document.querySelector(".identity")?.textContent.includes('+JSON.stringify(name)+')');
  });
  await check('New accounts can see each other and exchange private messages',async()=>{
   const peer=await open();
   await peer.until('!!document.querySelector("button.signup-link")');
   await peer.evaluate('document.querySelector("button.signup-link").click()');
   await peer.until('!!document.querySelector("input[name=confirmPassword]")');
   await form('username',name,peer);await form('password',password,peer);await form('confirmPassword',password,peer);
   await peer.evaluate('document.querySelector(".login-card button[type=submit]").click()');
   await peer.until('document.querySelector("[role=alert]")?.textContent.includes("already taken")');
   const peerName=name+' Peer';await form('username',peerName,peer);
   await peer.evaluate('document.querySelector(".login-card button[type=submit]").click()');
   await peer.until('document.querySelector(".identity")?.textContent.includes("Signed in")');
   const button='Array.from(document.querySelectorAll(".person")).find(x=>x.textContent.includes('+JSON.stringify(peerName+'Online')+'))';
   await page.until('!!('+button+')');await page.evaluate(button+'.click()');
   await page.until('!!document.querySelector("input[aria-label=Message]")');
   const message='Hello from a new local account';
   await page.evaluate('('+((value)=>{
    const input=document.querySelector('input[aria-label=Message]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
   }).toString()+')('+JSON.stringify(message)+')');
   await page.until('document.querySelector(".composer button[type=submit]")?.disabled===false');
   await page.evaluate('document.querySelector(".composer button[type=submit]").click()');
   const replyButton='Array.from(document.querySelectorAll(".person")).find(x=>x.textContent.includes('+JSON.stringify(name+'Online')+'))';
   await peer.until('!!('+replyButton+')');await peer.evaluate(replyButton+'.click()');
   await peer.until('Array.from(document.querySelectorAll(".bubble")).some(x=>x.textContent==='+JSON.stringify(message)+')');
  });
 }else{
 const [A,B,A2,C]=await check('Four isolated browser sessions',()=>Promise.all(Array.from({length:4},()=>open())));
 async function sign(page,name,password=creds[name]){await page.until('!!document.querySelector("form input[name=password]")');await page.evaluate('('+((u,p)=>{
   function edit(n,value){const input=document.querySelector(n);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}
   edit('input[name=username]',u);edit('input[name=password]',p);document.querySelector('form button[type=submit]').click();
 }).toString()+')('+JSON.stringify(name)+','+JSON.stringify(password)+')');}
 function buttons(label){return 'Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes('+JSON.stringify(label)+'))';}
 async function person(page,name){const find=buttons(name+'Online');await page.until('!!('+find+')');await page.evaluate(find+'.click()');await page.until('document.querySelector(".partner h1")?.textContent==='+JSON.stringify(name));await page.until('!!document.querySelector("input[aria-label=Message]")');}
 async function send(page,value){await page.evaluate('('+((p)=>{const i=document.querySelector('input[aria-label=Message]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,p);i.dispatchEvent(new Event('input',{bubbles:true}));}).toString()+')('+JSON.stringify(value)+')');const btn='document.querySelector(".composer button[type=submit]")';await page.until(btn+'?.disabled===false');await page.evaluate(btn+'.click()');}
 const has=(txt)=>'Array.from(document.querySelectorAll(".bubble")).some(x=>x.textContent==='+JSON.stringify(txt)+')';
 const once=(txt)=>'Array.from(document.querySelectorAll(".bubble")).filter(x=>x.textContent==='+JSON.stringify(txt)+').length===1';
 await check('Invalid sign-in does not disclose the account',async()=>{await sign(C,'someone-not-a-fixture','wrong');await C.until('document.body.innerText.includes("Invalid username or password")');});
 await check('Three accounts log in and presence appears',async()=>{await Promise.all([sign(A,'alessandro'),sign(A2,'alessandro'),sign(B,'bruno'),sign(C,'cristiano')]);await A.until('document.body.innerText.includes("Bruno")');await B.until('document.body.innerText.includes("Alessandro")');await C.until('document.body.innerText.includes("Bruno")');});
 await check('The sidebar shows the server-provided build label',async()=>{
  const expected=process.env.EXPECTED_RELEASE_LABEL||'Local build';
  assert.equal(await A.evaluate('document.querySelector(".release-label")?.textContent'),expected);
 });
 await check('Avatar changes sync to the second profile and other signed-in contacts',async()=>{
  const current=await A.evaluate('fetch("/api/session").then(r=>r.json()).then(x=>x.user.avatarId)');
  const choice=current==='scout'?'smith':'scout';const path='/assets/avatar-'+choice+'-v1.webp';
  const result=await A.evaluate('fetch("/api/profile/avatar",{method:"PATCH",headers:{"Content-Type":"application/json"},body:'+JSON.stringify(JSON.stringify({avatarId:choice}))+'}).then(r=>r.status)');
  assert.equal(result,200);
  const own='document.querySelector(".identity img")?.getAttribute("src")==='+JSON.stringify(path);
  await A2.until(own);
  const peer=buttons('AlessandroOnline');
  await B.until('('+peer+')?.querySelector("img")?.getAttribute("src")==='+JSON.stringify(path));
  const shot=await A2.call('Page.captureScreenshot',{format:'png'});
  await writeFile(join(report,'firelink-home.png'),Buffer.from(shot.data,'base64'));
 });
 await check('Alessandro and Bruno open the same private conversation',()=>Promise.all([person(A,'Bruno'),person(A2,'Bruno'),person(B,'Alessandro')]));
 // Headless Chrome can mark multiple browser contexts visible simultaneously.
 // Drive the visibility signal explicitly; the scroll geometry is real Chromium layout.
 const tabVisibility=(p,state)=>p.evaluate(`Object.defineProperty(document,'visibilityState',{configurable:true,value:${JSON.stringify(state)}});document.dispatchEvent(new Event('visibilitychange'))`);
 const receipt=(txt,status)=>'Array.from(document.querySelectorAll("[data-message-id]")).some(x=>x.querySelector(".bubble")?.textContent==='+JSON.stringify(txt)+' && x.querySelector(".stamp")?.textContent.endsWith('+JSON.stringify(' · '+status)+'))';
 await Promise.all([tabVisibility(A,'hidden'),tabVisibility(A2,'hidden')]);
 const text='PR1 witness '+new Date().toISOString();
 await check('Bruno sends; both Alessandro sessions receive one copy',async()=>{await send(B,text);await Promise.all([A.until(once(text)),A2.until(once(text)),B.until(once(text))]);await B.until('Array.from(document.querySelectorAll(".stamp")).some(x=>x.textContent.includes("Delivered"))');});
 await check('Offscreen and hidden do not read; foreground does, syncing the other device',async()=>{
  const target='Read receipt '+text;
  await A.call('Page.bringToFront');
  await A2.evaluate('document.querySelector(".home-link").click()');
  await A.evaluate('document.querySelector(".desk").style.maxHeight="110px"; document.querySelector(".desk").scrollTop=0');
  for(let i=0;i<4;i++)await send(B,'Earlier '+i+' '+text);
  await send(B,target);await A.until(once(target));await B.until(receipt(target,'Delivered'));
  await A2.until('!!document.querySelector(".unread-badge")');
  const node='Array.from(document.querySelectorAll("[data-message-id]")).find(x=>x.querySelector(".bubble")?.textContent==='+JSON.stringify(target)+')';
  const outside='('+node+').getBoundingClientRect().top>=document.querySelector(".desk").getBoundingClientRect().bottom';
  await A.evaluate('document.querySelector(".desk").scrollTop=0');
  await A.until(outside);
  await tabVisibility(A,'visible');await sleep(350);
  assert.equal(await B.evaluate(receipt(target,'Delivered')),true);
  await tabVisibility(A,'hidden');
  await A.evaluate('document.querySelector(".desk").scrollTop=document.querySelector(".desk").scrollHeight');
  await A.until('!('+outside+')');await sleep(350);
  assert.equal(await B.evaluate(receipt(target,'Delivered')),true);
  await tabVisibility(A,'visible');
  await B.until(receipt(target,'Read'));
  const shot=await B.call('Page.captureScreenshot',{format:'png'});
  await writeFile(join(report,'sender-read.png'),Buffer.from(shot.data,'base64'));
  // Other unread messages in the same conversation keep their badge.
  await A2.until('!!document.querySelector(".unread-badge")');
  await A.evaluate('document.querySelector(".desk").style.maxHeight=""');
  await A.until('document.querySelector(".desk").clientHeight>110');
  await A.evaluate('document.querySelector(".desk").scrollTop=0');
  await A2.until('!document.querySelector(".unread-badge")');
  await B.call('Page.reload');await person(B,'Alessandro');await B.until(receipt(target,'Read'));
  await person(A2,'Bruno');
  await tabVisibility(A2,'visible');
 });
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
  await A.until('document.querySelector(".composer button[type=submit]")?.disabled===true');
  assert.equal(await A.evaluate('document.querySelector("input[aria-label=Message]").value'),saved);
  await A.call('Network.emulateNetworkConditions',{offline:false,...network});
  await A.until('document.querySelector(".composer button[type=submit]")?.disabled===false');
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
 await check('Emoji picker inserts into the draft without sending',async()=>{
  await A.evaluate('document.querySelector('+JSON.stringify('button[aria-label="Choose emoji"]')+').click()');
  await A.until('!!document.querySelector(".emoji-picker")');
  await A.until('!!document.querySelector(".emoji-grid button")');
  await A.evaluate('document.querySelector(".emoji-grid button").click()');
  await A.until('document.querySelector("input[aria-label=Message]").value==="😀"');
  const emojiOnly='Array.from(document.querySelectorAll(".emoji-only")).some(x=>x.textContent==="😀")';
  assert.equal(await B.evaluate(emojiOnly),false);
  await send(A,'😀');await B.until(emojiOnly);
  for(const [value,selector] of [['👨‍👩‍👧‍👦','.emoji-only'],['🙌🏿','.emoji-only'],['🇧🇷','.emoji-only'],['1️⃣','.emoji-only'],['1','.bubble'],['Launch 🚀','.bubble']]){
   await send(A,value);
   await B.until('Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).some(n=>n.textContent==='+JSON.stringify(value)+')');
  }
  await A.evaluate('document.querySelector('+JSON.stringify('button[aria-label="Choose emoji"]')+').click()');
  await A.until('!!document.querySelector(".emoji-grid button")');
  await A.evaluate('('+(()=>{
   const input=document.querySelector('input[aria-label="Search emoji"]');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'rocket');
   input.dispatchEvent(new Event('input',{bubbles:true}));
  }).toString()+')()');
  await A.until('document.querySelector(".emoji-grid button")?.textContent==="🚀"');
  await A.evaluate('document.querySelector(".emoji-grid button").click()');
  await A.until('document.querySelector("input[aria-label=Message]").value==="🚀"');
 });
 await check('Home closes the conversation, stays signed in and keeps the draft',async()=>{
  await person(A,'Bruno');
  const draft='Keep this draft '+text;
  await A.evaluate('('+((value)=>{
   const input=document.querySelector('input[aria-label=Message]');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  }).toString()+')('+JSON.stringify(draft)+')');
  await A.evaluate('document.querySelector(".home-link").click()');
  await A.until('!!document.querySelector(".shrine")&&!document.querySelector(".composer")');
  assert.equal(await A.evaluate('fetch("/api/session").then(r=>r.status)'),200);
  assert.equal(await A.evaluate('document.querySelector(".home-link").getAttribute("aria-current")'),'page');
  await person(A,'Bruno');
  await A.until('document.querySelector("input[aria-label=Message]").value==='+JSON.stringify(draft));
 });
 await check('Home sounds once; the badge clears when the messages become visible',async()=>{
  await A.call('Emulation.setFocusEmulationEnabled',{enabled:true});
  await A.call('Input.dispatchMouseEvent',{type:'mousePressed',x:420,y:120,button:'left',clickCount:1});
  await A.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:420,y:120,button:'left',clickCount:1});
  await person(A,'Cristiano');
  await A.evaluate('document.querySelector(".home-link").click()');
  await A.until('!!document.querySelector(".shrine")');
  await A.call('Emulation.setFocusEmulationEnabled',{enabled:false});
  await C.call('Page.bringToFront');
  await person(C,'Alessandro');
  const badge='Array.from(document.querySelectorAll(".person")).some(x=>x.textContent.includes("Cristiano")&&!!x.querySelector(".unread-badge"))';
  const count=await A.evaluate('window.chimeStarts');
  await send(C,'First unread '+text);await A.until(badge);await A.until('window.chimeStarts==='+String(count+1));
  await A2.until(badge);
  await send(C,'Second unread '+text);await sleep(250);assert.equal(await A.evaluate('window.chimeStarts'),count+1);
  await A.call('Page.bringToFront');await person(A,'Cristiano');await tabVisibility(A,'visible');await A.until('!('+badge+')');
  await A2.until('!('+badge+')');
  await send(C,'Already open '+text);await A.until(has('Already open '+text));await C.until(receipt('Already open '+text,'Read'));assert.equal(await A.evaluate('window.chimeStarts'),count+1);
  await A.evaluate('document.querySelector(".home-link").click()');await send(C,'Unread again '+text);await A.until('window.chimeStarts==='+String(count+2));
  await A.call('Emulation.setFocusEmulationEnabled',{enabled:false});
 });
 await check('Private attachment persists and downloads only for a participant',async()=>{
  await Promise.all([person(A,'Bruno'),person(B,'Alessandro')]);
  const file=join(profile,'test-notes.pdf');const bytes=Buffer.from('%PDF-1.4\n% Synthetic local test\n%%EOF\n');
  await writeFile(file,bytes);
  await A.call('DOM.enable');const root=(await A.call('DOM.getDocument')).root.nodeId;
  const {nodeId}=await A.call('DOM.querySelector',{nodeId:root,selector:'input[type=file]'});
  await A.call('DOM.setFileInputFiles',{nodeId,files:[file]});
  await A.until('document.querySelector(".attachment-draft")?.textContent.includes("test-notes.pdf")');
  await A.call('Fetch.enable',{patterns:[{urlPattern:'*/attachments',requestStage:'Request'}]});
  const failure=new Promise((resolve,reject)=>A.on('Fetch.requestPaused',(event)=>{
   void A.call('Fetch.failRequest',{requestId:event.requestId,errorReason:'Failed'}).then(resolve,reject);
  }));
  await A.evaluate('document.querySelector(".composer button[type=submit]").click()');
  await failure;await A.call('Fetch.disable');A.on('Fetch.requestPaused',null);
  await A.until('document.querySelector(".pending")?.textContent.includes("Couldn’t upload")');
  await A.until('document.querySelector(".pending")?.textContent.includes("test-notes.pdf")');
  await A.evaluate('document.querySelector(".pending button").click()');
  const link='Array.from(document.querySelectorAll("a.sent-file")).find(x=>x.textContent.includes("test-notes.pdf"))';
  await B.until('!!('+link+')');
  const path=await B.evaluate('('+link+').getAttribute("href")');
  assert.equal(await B.evaluate('fetch('+JSON.stringify(path)+').then(r=>r.text())'),bytes.toString());
  assert.equal(await C.evaluate('fetch('+JSON.stringify(path)+').then(r=>r.status)'),404);
  await B.call('Page.reload');await person(B,'Alessandro');await B.until('!!('+link+')');
 });
 await check('Phone opens a full-width chat, keeps drafts and returns home',async()=>{
  const root='document.querySelector(".layout")';
  const selected='document.querySelector(".chat-head .partner h1")';
  const visible=(selector)=>'getComputedStyle(document.querySelector('+JSON.stringify(selector)+')).display!=="none"';
  const home='document.querySelector(".mobile-back")';
  try{
   for(const width of [390,320]){
    await A.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
    await A.call('Emulation.setTouchEmulationEnabled',{enabled:true});
    await A.evaluate('document.querySelector(".home-link").click()');
    await A.until('!'+root+'.classList.contains("chat-open")');
    await A.until(visible('.sidebar')+'&& !('+visible('.conversation')+')');
    assert.equal(await A.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true);
    await A.evaluate('document.querySelector(".change-avatar").click()');
    await A.until('document.querySelector(".avatar-dialog")?.open');
    const fit=await A.evaluate('(()=>{const r=document.querySelector(".avatar-dialog").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;})()');
    assert.equal(fit,true);
    if(width===390){const shot=await A.call('Page.captureScreenshot',{format:'png'});await writeFile(join(report,'firelink-picker-mobile.png'),Buffer.from(shot.data,'base64'));}
    await A.evaluate('document.querySelector(".avatar-actions .quiet").click()');
    await A.until('!document.querySelector(".avatar-dialog")');
    await person(A,'Bruno');
    await A.until(selected+'?.textContent==="Bruno"');
    await A.until(visible('.conversation')+'&& !('+visible('.sidebar')+')');
    const bounds=await A.evaluate('(()=>{const r=document.querySelector(".composer").getBoundingClientRect(),d=document.querySelector(".desk").getBoundingClientRect();return [r.width,r.bottom,d.height,window.innerHeight];})()');
    assert.ok(bounds[0]>=width-2 && bounds[1]<=bounds[3]+1 && bounds[2]>200);
    assert.ok(await A.evaluate(home+'.getBoundingClientRect().width>=44'));
    if(width===390){
     await person(B,'Alessandro');
     await send(A,'Mobile witness '+text);await B.until(has('Mobile witness '+text));
     await A.evaluate('('+(()=>{
      const input=document.querySelector('input[aria-label="Message"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Phone draft');
      input.dispatchEvent(new Event('input',{bubbles:true}));
     }).toString()+')()');
     const screenshot=await A.call('Page.captureScreenshot',{format:'png'});
     await writeFile(join(report,'mobile-chat.png'),Buffer.from(screenshot.data,'base64'));
     await A.evaluate(home+'.click()');await A.until(visible('.sidebar'));
     await person(A,'Bruno');
     await A.until('document.querySelector("input[aria-label=Message]").value==="Phone draft"');
    }
   }
  }finally{
   await A.call('Emulation.clearDeviceMetricsOverride');
   await A.call('Emulation.setTouchEmulationEnabled',{enabled:false});
  }
 });
 await check('Photo renders inline at a fixed size and stays private',async()=>{
  await Promise.all([person(A,'Bruno'),person(B,'Alessandro')]);
  const file=join(profile,'test-photo.png');
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2kAAAAASUVORK5CYII=','base64');
  await writeFile(file,bytes);
  const root=(await A.call('DOM.getDocument')).root.nodeId;
  const {nodeId}=await A.call('DOM.querySelector',{nodeId:root,selector:'input[type=file]'});
  await A.call('DOM.setFileInputFiles',{nodeId,files:[file]});
  await A.until('document.querySelector(".attachment-draft")?.textContent.includes("test-photo.png")');
  await send(A,'Photo '+text);
  const image='document.querySelector(".photo-preview img")';
  await B.until('!!document.querySelector(".photo-preview")');
  await B.evaluate('document.querySelector(".photo-preview").scrollIntoView({block:"center"})');
  await B.until(image+'?.naturalWidth===1');
  const src=await B.evaluate(image+'.getAttribute("src")');
  assert.equal(await B.evaluate(image+'.getAttribute("width")'),'224');
  assert.equal(await B.evaluate(image+'.getAttribute("height")'),'126');
  assert.equal(await B.evaluate('fetch('+JSON.stringify(src)+').then(r=>r.headers.get("content-type"))'),'image/png');
  assert.equal(await C.evaluate('fetch('+JSON.stringify(src)+').then(r=>r.status)'),404);
  assert.equal(await B.evaluate('fetch('+JSON.stringify(src)+',{credentials:"omit"}).then(r=>r.status)'),401);
  const pdf=await B.evaluate('document.querySelector("a.sent-file")?.getAttribute("href")');
  assert.ok(pdf);
  assert.equal(await B.evaluate('fetch('+JSON.stringify(pdf+'?preview=1')+').then(r=>r.status)'),404);
 });
 await check('Sign-out does not terminate the other browser profile',async()=>{await A.evaluate(buttons('Sign out')+'.click()');await A.until('!!document.querySelector("input[name=password]")');await A2.until('document.body.innerText.includes("Signed in")');});
 }
}catch(e){result.failure=e.message;console.error(e.message);if(!ws)console.error(logs);process.exitCode=1;}
finally{await writeFile(join(report,signupOnly?'signup-report.json':'browser-report.json'),JSON.stringify(result,null,2)+'\n');try{await browser?.('Browser.close');}catch{}ws?.close();chrome.kill();await rm(profile,{force:true,recursive:true}).catch(()=>{});}
