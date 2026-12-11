import type {Account,Presence as Person,SessionResponse as SessionPayload,HistoryResponse as HistoryPayload,LiveMessage,DeliveryStatus,SendMessage,Receipt} from '../shared/chat-contract.ts';
type SocketSendResult={ok:true;message:Message}|{ok:false;code:string};
type ClientEvents={
 connect:[];disconnect:[];connect_error:[Error & {data?:{code?:string}}];
 'session:ended':[];'presence:snapshot':[Person[]];'message:new':[Message];
 'message:delivered':[Receipt];
};
interface ClientSocket {
 connected:boolean;
 connect():void;
 disconnect():void;
 on<K extends keyof ClientEvents>(event:K,callback:(...args:ClientEvents[K])=>void):void;
 emit(event:'message:received',payload:{messageId:string}):void;
 timeout(ms:number):{emit(event:'message:send',payload:SendMessage,callback:(error:Error|null,out?:SocketSendResult)=>void):void};
}
interface SocketWindow extends Window {io(options:{autoConnect:boolean;transports:string[]}):ClientSocket}
class ApiError extends Error {
 readonly status:number;
 constructor(status:number,message:string){super(message);this.status=status;}
}
type Message=LiveMessage & {deliveryStatus?:DeliveryStatus};
type Pending={id:string;text:string;state:string};
type Conversation={id:string;person:Person};
const {createElement:h,useEffect,useRef,useState}=require("react") as typeof import("react");
const {createRoot}=require("react-dom/client") as typeof import("react-dom/client");
const el=(tag:string,cls:string,...children:import('react').ReactNode[])=>h(tag,{className:cls},...children);
const dt=(x:string)=>new Date(x).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
function fold(a:Message[], b:Message[]) {
 const m=new Map(a.map(x=>[x.id,x]));
 b.forEach(x=>{const previous=m.get(x.id);m.set(x.id,{...previous,...x,...(previous?.deliveryStatus==='delivered'?{deliveryStatus:'delivered'}:{})});});
 return [...m.values()].sort((x,y)=>x.createdAt.localeCompare(y.createdAt)||x.id.localeCompare(y.id));
}
async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const r=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 if(!r.ok){throw new ApiError(r.status,r.status===404?'Conversation not found':r.status===401?'Sign in again':r.status===429?'Too many attempts. Try again shortly.':'Request failed');}
 return (r.status===204?null:await r.json()) as T;
}
function Eye({visible}:{visible:boolean}){
 return h('svg',{width:20,height:20,viewBox:'0 0 20 20',fill:'none','aria-hidden':true},
  h('path',{d:'M1.7 10s3-5 8.3-5 8.3 5 8.3 5-3 5-8.3 5-8.3-5-8.3-5Z',stroke:'currentColor',strokeWidth:1.3,strokeLinejoin:'round'}),
  h('circle',{cx:10,cy:10,r:2.2,stroke:'currentColor',strokeWidth:1.3}),
  visible?h('path',{d:'M3 3l14 14',stroke:'currentColor',strokeWidth:1.3,strokeLinecap:'round'}):null);
}
function PasswordField({field,label,value,change,visible,toggle,signup}:{field:string;label:string;value:string;change:(v:string)=>void;visible:boolean;toggle:()=>void;signup:boolean}){
 const id='account-'+field;
 return el('div','password-field',
  h('label',{htmlFor:id},label),
  el('div','password-control',
   h('input',{id,name:field,required:true,type:visible?'text':'password',placeholder:field==='password'?(signup?'Choose a password':'Enter your password'):'Repeat your password',maxLength:256,autoComplete:signup?'new-password':'current-password',value,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>change(e.currentTarget.value)}),
   h('button',{type:'button',className:'password-eye','aria-label':(visible?'Hide ':'Show ')+label.toLowerCase(),'aria-pressed':visible,'data-password-field':field,onClick:toggle},h(Eye,{visible}))));
}
const badge=(name:string)=>el('span','avatar',name.slice(0,1));
function App(){
 const [me,setMe]=useState<Account|null>(null);const [boot,setBoot]=useState(true);const [people,setPeople]=useState<Person[]>([]);
 const [selected,setSelected]=useState<Conversation|null>(null);const [messages,setMessages]=useState<Record<string,Message[]>>({});const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [pending,setPending]=useState<Record<string,Pending[]>>({});const [cursor,setCursor]=useState<string|null>(null);const [online,setOnline]=useState(false);
 const [loginBusy,setLoginBusy]=useState(false),[user,setUser]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState('');
 const [signup,setSignup]=useState(false),[confirmPassword,setConfirmPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[showConfirmation,setShowConfirmation]=useState(false);
 const [loading,setLoading]=useState(false),[historyError,setHistoryError]=useState('');const [busyOlder,setBusyOlder]=useState(false);
 const socket=useRef<ClientSocket|null>(null), active=useRef<Conversation|null>(null), feed=useRef<HTMLDivElement|null>(null), bottom=useRef<HTMLDivElement|null>(null);const generation=useRef(0);
 const reset=()=>{generation.current++;active.current=null;setMe(null);setPeople([]);setSelected(null);setMessages({});setPending({});setDrafts({});setCursor(null);};
 const change=(id:string,ms:Message[])=>setMessages(m=>({...m,[id]:fold(m[id]||[],ms)}));
 const putPending=(id:string,v:Pending,remove=false)=>setPending(cur=>({...cur,[id]:remove?(cur[id]||[]).filter((i:Pending)=>i.id!==v.id):[...(cur[id]||[]).filter((i:Pending)=>i.id!==v.id),v]}));
 useEffect(()=>{api<SessionPayload>('session').then(x=>setMe(x.user)).catch(()=>{}).finally(()=>setBoot(false));},[]);
 useEffect(()=>{
   if(!me)return;const who=me.id;const c=(window as unknown as SocketWindow).io({autoConnect:false,transports:['websocket']});socket.current=c;
   c.on('connect',()=>{setOnline(navigator.onLine);if(active.current)void refresh(active.current.id);});
   const offline=()=>setOnline(false); const back=()=>{if(c.connected){setOnline(true);if(active.current)void refresh(active.current.id);}else c.connect();};
   window.addEventListener('offline',offline);window.addEventListener('online',back);
   c.on('disconnect',()=>setOnline(false));c.on('connect_error',e=>{setOnline(false);if(e?.data?.code==='UNAUTHENTICATED'){reset();setError('Your session ended. Sign in again.');}});
   c.on('session:ended',()=>{reset();setError('Your session ended. Sign in again.');});
   c.on('presence:snapshot',(x:Person[])=>setPeople(x));
   c.on('message:new',(msg:Message)=>{change(msg.conversationId,[msg]);if(msg.authorId!==who)c.emit('message:received',{messageId:msg.id});if(active.current?.id===msg.conversationId&&(!feed.current||feed.current.scrollHeight-feed.current.scrollTop-feed.current.clientHeight<150))requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}));});
   c.on('message:delivered',({conversationId,messageId})=>setMessages(x=>({...x,[conversationId]:(x[conversationId]||[]).map((m:Message)=>m.id===messageId?{...m,deliveryStatus:'delivered'}:m)})));
   c.connect();return()=>{window.removeEventListener('offline',offline);window.removeEventListener('online',back);c.disconnect();socket.current=null;setOnline(false);};
 },[me]);
 function resetPasswords(){setPassword('');setConfirmPassword('');setShowPassword(false);setShowConfirmation(false);}
 function switchForm(){setSignup(!signup);resetPasswords();setError('');}
 async function authenticate(e:import('react').FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');
  if(signup&&Array.from(password).length<6){setError('Password must have at least 6 characters.');return;}
  if(signup&&password!==confirmPassword){setError('Passwords do not match.');return;}
  setLoginBusy(true);
  try{
   const data=await api<SessionPayload>(signup?'accounts':'session','POST',signup?{username:user,password,confirmPassword}:{username:user,password});
   setMe(data.user);setSignup(false);resetPasswords();
  }catch(e){
   if(e instanceof ApiError&&e.status===429)setError(e.message);
   else if(signup&&e instanceof ApiError&&e.status===409)setError('That username is already taken.');
   else if(signup&&e instanceof ApiError&&e.status===400)setError('Check the username and password.');
   else if(!signup&&e instanceof ApiError&&e.status===401)setError('Invalid username or password.');
   else setError(signup?'Could not create your account. Try again.':'Could not sign in. Try again.');
  }finally{setLoginBusy(false);}
 }
 async function logout(){try{await api('session','DELETE');}finally{reset();setUser('');setError('');}}
 async function refresh(id:string){try{const h=await api<HistoryPayload>('conversations/'+id+'/messages');change(id,h.messages);if(active.current?.id===id){setCursor(h.nextCursor);setHistoryError('');}return true;}catch(e){if(active.current?.id===id)setHistoryError(e instanceof ApiError&&e.status===404?'Conversation not found':'Couldn’t load messages');return false;}}
 async function open(p:Person){const token=++generation.current;setLoading(true);setHistoryError('');setCursor(null);try{const c=await api<{id:string}>('conversations/direct','POST',{recipientId:p.id});if(token!==generation.current)return;const next={id:c.id,person:p};active.current=next;setSelected(next);await refresh(c.id);if(token===generation.current)queueMicrotask(()=>bottom.current?.scrollIntoView({block:'nearest'}));}catch(e){if(token===generation.current)setHistoryError(e instanceof ApiError&&e.status===404?'Conversation not found':'Couldn’t load messages');}finally{if(token===generation.current)setLoading(false);}}
 async function older(){if(!selected)return;const id=selected.id, before=feed.current?.scrollHeight||0;if(!cursor||busyOlder)return;setBusyOlder(true);try{const h=await api<HistoryPayload>('conversations/'+id+'/messages?cursor='+encodeURIComponent(cursor));change(id,h.messages);if(active.current?.id===id)setCursor(h.nextCursor);requestAnimationFrame(()=>{if(feed.current&&active.current?.id===id)feed.current.scrollTop=feed.current.scrollHeight-before;});}catch{if(active.current?.id===id)setHistoryError('Couldn’t load messages');}finally{setBusyOlder(false);}}
 function dispatch(id:string,p:Pending){
   const c=socket.current;if(!c?.connected){putPending(id,{...p,state:'unconfirmed'});return;}
   putPending(id,{...p,state:'sending'});
   c.timeout(5500).emit('message:send',{conversationId:id,sendId:p.id,text:p.text},(err,out)=>{
    if(err||!out?.ok){putPending(id,{...p,state:err?'unconfirmed':'failed'});return;}
    change(id,[out.message]);putPending(id,p,true);if(active.current?.id===id)requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}));
   });
 }
 function send(e:import('react').FormEvent<HTMLFormElement>){e.preventDefault();const id=selected?.id;const t=id?drafts[id]:'';if(!online||!t?.trim()||!id)return;setDrafts(d=>({...d,[id]:''}));dispatch(id,{id:crypto.randomUUID(),text:t,state:'sending'});}
 const id=selected?.id;const contact=selected?people.find(x=>x.id===selected.person.id)||selected.person:null;
 if(boot)return el('main','shell',el('div','center','Opening local demo…'));
 if(!me)return el('main','shell login',
  el('section','intro',el('div','brand',el('span','sigil','GR'),'Garbiati Realtime'),
  el('div','lede',el('p','eyebrow','Private messaging'),h('h1',null,'A quiet place',h('br'),'to talk.'),el('p','muted','See who’s online and start a private conversation.')),
  el('div','seal','GR'),el('footer','intro-foot','LOCAL DEMO / PRD 01')),
  h('form',{className:'login-card',onSubmit:authenticate},
   h('h2',null,signup?'Create account':'Sign in'),
   el('p','muted',signup?'Create an account for this local demo.':'Sign in to your local account.'),
   h('label',null,'Username',h('input',{name:'username',required:true,autoComplete:'username',maxLength:64,placeholder:signup?'Choose a username':'Enter your username',value:user,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>setUser(e.currentTarget.value)})),
   h(PasswordField,{field:'password',label:'Password',value:password,change:setPassword,visible:showPassword,toggle:()=>setShowPassword(v=>!v),signup}),
   signup?el('small','muted password-hint','At least 6 characters.'):null,
   signup?h(PasswordField,{field:'confirmPassword',label:'Confirm password',value:confirmPassword,change:setConfirmPassword,visible:showConfirmation,toggle:()=>setShowConfirmation(v=>!v),signup}):null,
   error?h('p',{className:'alert',role:'alert'},error):null,
   h('button',{type:'submit',disabled:loginBusy},loginBusy?(signup?'Creating account…':'Signing in…'):(signup?'Create account':'Sign in')),
   h('button',{type:'button',className:'quiet signup-link',disabled:loginBusy,onClick:switchForm},signup?'Back to sign in':'New here? Sign up')));

 return el('main','shell layout',
  el('aside','sidebar',el('div','brand',el('span','sigil','GR'),el('div','brand-title','Garbiati Realtime',el('small','muted','Local demo'))),h('h2',{className:'section-heading'},'People'),
  ...people.filter((p:Person)=>p.id!==me.id).map((p:Person)=>h('button',{key:p.id,type:'button',className:'person '+(contact?.id===p.id?'selected':''),disabled:!p.online&&contact?.id!==p.id,onClick:()=>open(p)},badge(p.name),el('span','person-name',p.name,el('small','person-presence',el('i',p.online?'dot live':'dot'),p.online?'Online':'Offline')))),
  el('div','identity',badge(me.name),el('span','person-name',me.name,el('small','muted',online?'Signed in':'Reconnecting')),h('button',{type:'button',className:'quiet',onClick:logout},'Sign out'))),
  el('section','conversation',
    contact?el('header','chat-head',badge(contact.name),el('div','partner',h('h1',null,contact.name),el('small','muted','Private conversation')),el('span','presence',el('i',contact.online?'dot live':'dot'),contact.online?'Online':'Offline')):el('header','chat-head',h('h1',null,'Private chat')),
    h('div',{className:'desk',ref:feed,onScroll:()=>{const pane=feed.current;if(pane&&pane.scrollTop<24&&pane.scrollHeight>pane.clientHeight+30&&cursor&&!busyOlder)void older();}},
      !online?h('div',{className:'alert',role:'status'},'Reconnecting… Your draft is kept.'):null,
      historyError?h('div',{className:'center',role:'alert'},historyError,id?h('button',{type:'button',onClick:()=>refresh(id)},'Try again'):null):null,
      loading?h('div',{className:'history-loading',role:'status'},'Loading messages…'):null,
      !id&&!historyError&&!loading?el('div','center',h('h2',null,people.some(p=>p.id!==me.id&&p.online)?'Start a conversation':'No one is online'),el('p','muted',people.some(p=>p.id!==me.id&&p.online)?'Select someone who’s online in the People list.':'People will appear as online when they connect.')):null,
      id?el('div','timeline',cursor?h('button',{type:'button',className:'older quiet',onClick:older,disabled:busyOlder},busyOlder?'Loading…':'Load older messages'):null,
        el('div','day','TODAY'),...((messages[id]||[]) as Message[]).map(m=>h('div',{key:m.id,className:'message '+(m.authorId===me.id?'out':''),'data-message-id':m.id},el('p','bubble',m.text),el('small','stamp',dt(m.createdAt)+(m.authorId===me.id?' · '+(m.deliveryStatus==='delivered'?'Delivered':'Saved · awaiting delivery'):'') ))),
        ...((pending[id]||[]) as Pending[]).map(p=>h('div',{key:p.id,className:'message out pending'},el('p','bubble',p.text),el('small','stamp',p.state==='sending'?'Sending…':p.state==='failed'?'Couldn’t send':'Send not confirmed'),p.state!=='sending'?h('button',{type:'button',className:'quiet',disabled:!online,onClick:()=>dispatch(id,p)},'Try again'):null)),
      h('div',{ref:bottom,'aria-hidden':true})):null),
    id?h('form',{className:'composer',onSubmit:send},h('input',{value:drafts[id]||'',placeholder:'Write a message…','aria-label':'Message',maxLength:4000,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>{const text=e.currentTarget.value;setDrafts(d=>({...d,[id]:text}));}}),h('button',{type:'submit',disabled:!online||!(drafts[id]||'').trim()},'Send'),el('small','hint',online?'Private to you and '+(contact?.name??'your contact'):'Send manually when the connection returns.'),el('div','keys',el('kbd','key','Tab'),' Move focus  ',el('kbd','key','Enter'),' Activate')):null));
}
const root=document.getElementById('root');
if(root)createRoot(root).render(h(App));
