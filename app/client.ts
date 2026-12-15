import type {Account,AvatarId,Presence as Person,SessionResponse as SessionPayload,HistoryResponse as HistoryPayload,LiveMessage,DeliveryStatus,SendMessage,Receipt,ReadReceipt} from '../shared/chat-contract.ts';
type SocketSendResult={ok:true;message:Message}|{ok:false;code:string};
type ClientEvents={
 connect:[];disconnect:[];connect_error:[Error & {data?:{code?:string}}];
 'session:ended':[];'presence:snapshot':[Person[]];'profile:changed':[Account];'message:new':[Message];
 'message:delivered':[Receipt];'message:read':[ReadReceipt];
};
type WithTimeout={
 emit(event:'message:send',payload:SendMessage,callback:(error:Error|null,out?:SocketSendResult)=>void):void;
 emit(event:'message:read',payload:{conversationId:string;messageIds:string[]},callback:(error:Error|null,out?:{ok:boolean;receipts?:ReadReceipt[]})=>void):void;
};
interface ClientSocket {
 connected:boolean;
 connect():void;
 disconnect():void;
 on<K extends keyof ClientEvents>(event:K,callback:(...args:ClientEvents[K])=>void):void;
 emit(event:'message:received',payload:{messageId:string}):void;
 timeout(ms:number):WithTimeout;
}
interface SocketWindow extends Window {io(options:{autoConnect:boolean;transports:string[]}):ClientSocket}
class ApiError extends Error {
 readonly status:number;
 constructor(status:number,message:string){super(message);this.status=status;}
}
type Message=LiveMessage & {deliveryStatus?:DeliveryStatus;readAt?:string|null};
type Pending={id:string;text:string;state:string;file?:File};
const attachmentLimit=5*1024*1024;
const attachmentTypes=['image/jpeg','image/png','image/webp','application/pdf'];
type Conversation={id:string;person:Person};
const {createElement:h,useEffect,useRef,useState}=require("react") as typeof import("react");
const {createRoot}=require("react-dom/client") as typeof import("react-dom/client");
const el=(tag:string,cls:string,...children:import('react').ReactNode[])=>h(tag,{className:cls},...children);
const dt=(x:string)=>new Date(x).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
function fold(a:Message[], b:Message[]) {
 const m=new Map(a.map(x=>[x.id,x]));
 b.forEach(x=>{const previous=m.get(x.id);m.set(x.id,{...previous,...x,readAt:previous?.readAt??x.readAt,...(previous?.deliveryStatus==='delivered'?{deliveryStatus:'delivered'}:{})});});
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
const localSignup=window.location.protocol==='http:'&&window.location.hostname==='localhost';

function PasswordField({field,label,value,change,visible,toggle,signup}:{field:string;label:string;value:string;change:(v:string)=>void;visible:boolean;toggle:()=>void;signup:boolean}){
 const id='account-'+field;
 return el('div','password-field',
  h('label',{htmlFor:id},label),
  el('div','password-control',
   h('input',{id,name:field,required:true,type:visible?'text':'password',placeholder:field==='password'?(signup?'Choose a password':'Enter your password'):'Repeat your password',maxLength:256,autoComplete:signup?'new-password':'current-password',value,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>change(e.currentTarget.value)}),
   h('button',{type:'button',className:'password-eye','aria-label':(visible?'Hide ':'Show ')+label.toLowerCase(),'aria-pressed':visible,'data-password-field':field,onClick:toggle},h(Eye,{visible}))));
}
function HomeIcon(){
 return h('svg',{width:20,height:20,viewBox:'0 0 20 20',fill:'none','aria-hidden':true,stroke:'currentColor',strokeWidth:1.35,strokeLinecap:'round',strokeLinejoin:'round'},
  h('path',{d:'M2.5 9 10 3l7.5 6M4.5 7.5V17h11V7.5M8 17v-4.1a2 2 0 0 1 4 0V17'}));
}
function ComposerIcon({kind}:{kind:'emoji'|'clip'}){
 return h('svg',{width:21,height:21,viewBox:'0 0 22 22',fill:'none','aria-hidden':true,stroke:'currentColor',strokeWidth:1.4,strokeLinecap:'round',strokeLinejoin:'round'},
  kind==='clip'?h('path',{d:'M15.6 6.4 8.7 13.3a2 2 0 0 0 2.8 2.8l7-7a3.3 3.3 0 0 0-4.7-4.7l-8 8a4.7 4.7 0 0 0 6.6 6.6l6.6-6.6'}):
  [h('circle',{key:'face',cx:11,cy:11,r:8}),h('path',{key:'smile',d:'M7.3 12.3a4 4 0 0 0 7.4 0'}),h('circle',{key:'l',cx:8.3,cy:8.5,r:.45}),h('circle',{key:'r',cx:13.7,cy:8.5,r:.45})]);
}
type EmojiCatalog=Record<string,[symbol:string,name:string][]>;
const emojiPattern=(()=>{try{return new RegExp('^(?:\\p{RGI_Emoji})+$','v');}catch{return /^(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F)+$/u;}})();
const tones=['','🏻','🏼','🏽','🏾','🏿'];
const groupIcons=['😀','👋','🐾','🍽️','🌍','⚽','💡','💟','🏁'];
let emojiCatalog:Promise<EmojiCatalog>|undefined;
function loadEmojiCatalog(){
 return emojiCatalog??=fetch('/assets/emoji-17.json').then(r=>{
  if(!r.ok)throw new Error('Emoji catalog unavailable');
  return r.json() as Promise<EmojiCatalog>;
 }).catch(error=>{emojiCatalog=undefined;throw error;});
}
function emojiKey(value:string){return value.replace(/[🏻🏼🏽🏾🏿\uFE0F]/gu,'');}
function EmojiPicker({insert}:{insert:(value:string)=>void}){
 const [catalog,setCatalog]=useState<EmojiCatalog|null>(null),[query,setQuery]=useState(''),[group,setGroup]=useState('Smileys & Emotion'),[tone,setTone]=useState(''),[error,setError]=useState(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{let current=true;void loadEmojiCatalog().then(data=>{if(current)setCatalog(data);},()=>{if(current)setError(true);});return()=>{current=false;};},[attempt]);
 const groups=Object.keys(catalog??{}),search=query.trim().toLowerCase();
 return h('section',{className:'emoji-picker','aria-label':'Emoji picker'},
  el('div','emoji-header',h('strong',null,'Emojis'),
   h('select',{'aria-label':'Skin tone',value:tone,onChange:(e:import('react').ChangeEvent<HTMLSelectElement>)=>setTone(e.currentTarget.value)},
    ...tones.map((entry,i)=>h('option',{key:entry,value:entry},i?'✋'+entry+' '+['','Light','Medium-light','Medium','Medium-dark','Dark'][i]:'Skin tone')))),
  h('input',{'aria-label':'Search emoji',placeholder:'Search emoji',autoFocus:true,value:query,
   onKeyDown:(e:import('react').KeyboardEvent<HTMLInputElement>)=>{if(e.key==='Enter')e.preventDefault();},
   onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>setQuery(e.currentTarget.value)}),
  error?h('button',{type:'button',onClick:()=>{setError(false);setAttempt(n=>n+1);}},'Retry loading emojis'):null,
  !error&&!catalog?h('p',{role:'status'},'Loading emojis…'):null,
  groups.length?el('div','emoji-categories',...groups.map((g,i)=>h('button',{key:g,type:'button','aria-label':g,title:g,'aria-pressed':!search&&group===g,onClick:()=>{setQuery('');setGroup(g);}},groupIcons[i]))):null,
  catalog?h(EmojiGrid,{key:search||group,catalog,group,search,tone,insert}):null);
}
function EmojiGrid({catalog,group,search,tone,insert}:{catalog:EmojiCatalog;group:string;search:string;tone:string;insert:(value:string)=>void}){
 const sections=Object.entries(catalog).filter(([g])=>search||g===group).map(([g,entries])=>{
  const selected=new Map<string,[string,string]>();
  for(const [symbol,name] of entries){
   const key=emojiKey(symbol),modifiers=symbol.match(/[🏻🏼🏽🏾🏿]/gu);
   if(!modifiers) {if(!selected.has(key))selected.set(key,[symbol,name]);}
   else if(tone&&modifiers.every(m=>m===tone))selected.set(key,[symbol,name]);
  }
  const candidates=search?entries.filter(([symbol,name])=>symbol===search||name.toLowerCase().includes(search)):Array.from(selected.values());
  const matches=search?Array.from(new Map(candidates.map(([symbol,name])=>[name===search||symbol===search?symbol:emojiKey(symbol),symbol===search?[symbol,name] as [string,string]:selected.get(emojiKey(symbol))??[symbol,name] as [string,string]])).values()):candidates;
  return [g,matches] as const;
 }).filter(([,matches])=>matches.length);
 return el('div','emoji-results',...(sections.length?sections.map(([name,matches])=>h('div',{key:name},
  el('p','emoji-group',name),el('div','emoji-grid',...matches.map(([symbol,label])=>h('button',{key:symbol,type:'button','aria-label':'Insert '+symbol,title:label,onClick:()=>insert(symbol)},symbol))))):[h('p',{role:'status',key:'empty'},'No emojis found.')]));
}
function messageText(text:string){
 return text?el('p',emojiPattern.test(text.replace(/\s/g,''))?'emoji-only':'bubble',text):null;
}
function MessageAttachment({url,name,mimeType}:{url:string;name:string;mimeType:string}){
 const slot=useRef<HTMLDivElement|null>(null);
 const [visible,setVisible]=useState(false),[failed,setFailed]=useState(false);
 const image=['image/jpeg','image/png','image/webp'].includes(mimeType);
 useEffect(()=>{
  if(!image||!slot.current||!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(items=>{if(items.some(item=>item.isIntersecting)){setVisible(true);observer.disconnect();}});
  observer.observe(slot.current);return()=>observer.disconnect();
 },[image]);
 if(!image||failed)return h('a',{className:'sent-file',href:url,download:name},h(ComposerIcon,{kind:'clip'}),el('span','file-name',name),el('small','muted','Download'));
 return h('div',{className:'photo-card',ref:slot},
  h('a',{className:'photo-preview',href:url+'?preview=1',target:'_blank',rel:'noopener','aria-label':'Open photo '+name},
   visible?h('img',{src:url+'?preview=1',alt:name,width:224,height:126,decoding:'async',onError:()=>setFailed(true)}):null),
  el('div','photo-meta',el('span','file-name',name),h('a',{className:'photo-download',href:url,download:name},'Download')));
}
async function uploadMessage(id:string,p:Pending):Promise<Message>{
 if(!p.file)throw new Error('Attachment missing');
 const meta=new TextEncoder().encode(JSON.stringify({name:p.file.name,mime:p.file.type,sendId:p.id,caption:p.text}));
 const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,meta.length);
 const response=await fetch('/api/conversations/'+id+'/attachments',{method:'POST',body:new Blob([prefix,meta,p.file]),
  headers:{'Content-Type':'application/octet-stream'}});
 if(!response.ok)throw new ApiError(response.status,'Couldn’t upload '+p.file?.name+'.');
 const data=await response.json() as {message:Message};return data.message;
}
const avatarCatalog:Record<AvatarId,string>={scout:'Scout',smith:'Smith',healer:'Healer',scholar:'Scholar',warden:'Warden',minstrel:'Minstrel'};
const avatarIds=Object.keys(avatarCatalog) as AvatarId[];
const phoneQuery='(max-width: 700px), (max-width: 950px) and (pointer: coarse)';
function Portrait({account}:{account:Account}){
 const [failed,setFailed]=useState<AvatarId|null>(null);
 return el('span','avatar portrait',avatarIds.includes(account.avatarId)&&failed!==account.avatarId
  ?h('img',{src:'/assets/avatar-'+account.avatarId+'-v1.webp',onError:()=>setFailed(account.avatarId),alt:'',width:40,height:40,decoding:'async'})
  :Array.from(account.name)[0]||'?');
}
function Shrine(){
 const srcSet=(format:string)=>'/assets/shrine-v1-960.'+format+' 960w, /assets/shrine-v1-1440.'+format+' 1440w';
 const sizes='(max-width: 950px) 100vw, calc(100vw - 246px)';
 return el('section','shrine',h('picture',{className:'shrine-art','aria-hidden':true},
  h('source',{type:'image/avif',srcSet:srcSet('avif'),sizes}),
  h('img',{src:'/assets/shrine-v1-960.webp',srcSet:srcSet('webp'),sizes,alt:'',width:960,height:542,decoding:'async',fetchPriority:'high'})),
  el('div','shrine-copy',h('h1',null,'The Shrine'),h('p',null,'Choose someone to talk to.')));
}
function AvatarPicker({account,onClose,onSaved}:{account:Account;onClose:()=>void;onSaved:(a:Account)=>void}){
 const dialog=useRef<HTMLDialogElement|null>(null);
 const [choice,setChoice]=useState(account.avatarId);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal();},[]);
 async function save(e:import('react').FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||choice===account.avatarId)return;
  setBusy(true);setError('');
  try{const result=await api<SessionPayload>('profile/avatar','PATCH',{avatarId:choice});onSaved(result.user);onClose();}
  catch{setError('Couldn’t save your avatar. Try again.');}
  finally{setBusy(false);}
 }
 return h('dialog',{ref:dialog,className:'avatar-dialog','aria-labelledby':'avatar-dialog-title','aria-describedby':'avatar-dialog-description',onCancel:(e:import('react').SyntheticEvent)=>{e.preventDefault();if(!busy)onClose();}},
  h('form',{onSubmit:save},
   h('h2',{id:'avatar-dialog-title'},'Choose your avatar'),
   h('p',{id:'avatar-dialog-description',className:'muted'},'This portrait appears next to your name.'),
   h('fieldset',{className:'avatar-options',disabled:busy},h('legend',{className:'screen-reader'},'Available portraits'),
    ...avatarIds.map(id=>h('label',{key:id,className:'avatar-option'},
      h('input',{type:'radio',name:'avatarId',value:id,checked:choice===id,onChange:()=>setChoice(id)}),
      el('span','avatar-choice',h(Portrait,{account:{...account,avatarId:id}}),el('span','avatar-option-name',avatarCatalog[id]),choice===id?h('span',{className:'avatar-selected-mark','aria-hidden':true},'✓'):null)))),
   error?h('p',{role:'alert',className:'alert'},error):null,
   el('div','avatar-actions',h('button',{type:'button',className:'quiet',disabled:busy,onClick:onClose},'Cancel'),
    h('button',{type:'submit',className:'avatar-save',disabled:busy||choice===account.avatarId},busy?'Saving…':'Save avatar'))));
}

type GeneratedInvite={url:string;expiresAt:string};
function InviteLink({invite,onClose}:{invite:GeneratedInvite;onClose:()=>void}){
 const d=useRef<HTMLDialogElement|null>(null),link=useRef<HTMLInputElement|null>(null);
 const [copied,setCopied]=useState(false);
 useEffect(()=>{d.current?.showModal();},[]);
 async function copy(){try{await navigator.clipboard.writeText(invite.url);setCopied(true);}catch{link.current?.select();}}
 return h('dialog',{ref:d,className:'avatar-dialog invite-dialog','aria-labelledby':'invite-link-title',onCancel:(event:import('react').SyntheticEvent)=>{event.preventDefault();onClose();}},
  h('h2',{id:'invite-link-title'},'Your invite is ready'),
  el('p','muted','One person can use this link. It expires in 24 hours.'),
  h('input',{ref:link,'aria-label':'Invite link',value:invite.url,readOnly:true,onFocus:()=>link.current?.select()}),
  el('div','avatar-actions',h('button',{type:'button',className:'quiet',onClick:onClose},'Done'),h('button',{type:'button',onClick:copy},copied?'Copied':'Copy link')));
}
function currentInvite(){
 const hash=window.location.hash;
 return /^#invite=[A-Za-z0-9_-]{43}$/.test(hash)?hash.slice(8):null;
}
function App(){
 const [me,setMe]=useState<Account|null>(null);const [boot,setBoot]=useState(true);const [people,setPeople]=useState<Person[]>([]);
 const [selected,setSelected]=useState<Conversation|null>(null);const [messages,setMessages]=useState<Record<string,Message[]>>({});const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [pending,setPending]=useState<Record<string,Pending[]>>({});const [cursor,setCursor]=useState<string|null>(null);const [online,setOnline]=useState(false);
 const [chosenFiles,setChosenFiles]=useState<Record<string,File|undefined>>({});
 const [uploadError,setUploadError]=useState('');
 const [emojiOpen,setEmojiOpen]=useState(false);
 const mobileTitle=useRef<HTMLHeadingElement|null>(null),mobileList=useRef<HTMLHeadingElement|null>(null);
 const [phone,setPhone]=useState(()=>matchMedia(phoneQuery).matches);
 const [choosingAvatar,setChoosingAvatar]=useState(false);
 const changeAvatar=useRef<HTMLButtonElement|null>(null);
 const mobileMode=()=>matchMedia(phoneQuery).matches;
 useEffect(()=>{const q=matchMedia(phoneQuery),update=()=>setPhone(q.matches);q.addEventListener('change',update);return()=>q.removeEventListener('change',update);},[]);
 function closeAvatar(){setChoosingAvatar(false);requestAnimationFrame(()=>changeAvatar.current?.focus());}
 function updateProfile(account:Account){
  setMe(current=>current?.id===account.id&&current.avatarId!==account.avatarId?{...current,avatarId:account.avatarId}:current);
  setPeople(current=>current.map(p=>p.id===account.id?{...p,avatarId:account.avatarId}:p));
 }
 useEffect(()=>{
  const viewport=window.visualViewport;
  if(!viewport)return;
  const resize=()=>{if(viewport.scale===1)document.documentElement.style.setProperty('--chat-viewport-height',viewport.height+'px');};
  resize();viewport.addEventListener('resize',resize);
  return()=>{viewport.removeEventListener('resize',resize);document.documentElement.style.removeProperty('--chat-viewport-height');};
 },[]);
 useEffect(()=>{if(selected&&mobileMode())mobileTitle.current?.focus({preventScroll:true});},[selected]);
 const [unread,setUnread]=useState<Record<string,Set<string>>>({});
 const unreadRef=useRef<Record<string,Set<string>>>({});
 const receivedIds=useRef(new Set<string>());
 const audio=useRef<AudioContext|null>(null);
 const draftInput=useRef<HTMLInputElement|null>(null),fileInput=useRef<HTMLInputElement|null>(null);
 function unlockAudio(){try{const c=audio.current??new AudioContext();audio.current=c;if(c.state==='suspended')void c.resume().catch(()=>{});}catch{/* badges do not depend on audio */}}
 function playChime(){
  const c=audio.current;if(!c||c.state!=='running')return;
  try{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime;o.type='sine';o.frequency.setValueAtTime(740,t);o.frequency.setValueAtTime(988,t+.07);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.055,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.26);
   o.connect(g);g.connect(c.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.27);
  }catch{/* Keep the badge even if playback is unavailable. */}
 }
 function clearReadBadges(ids:Set<string>){
  let next=unreadRef.current;
  for(const [person,pending] of Object.entries(next)){
   const remaining=new Set([...pending].filter(id=>!ids.has(id)));
   if(remaining.size===pending.size)continue;
   if(next===unreadRef.current)next={...next};
   if(remaining.size)next[person]=remaining;else delete next[person];
  }
  if(next!==unreadRef.current){unreadRef.current=next;setUnread(next);}
 }
 function applyReads(receipts:ReadReceipt[]){
  if(!receipts.length)return;
  const conversation=receipts[0].conversationId, read=new Map(receipts.map(r=>[r.messageId,r.readAt]));
  setMessages(current=>({...current,[conversation]:(current[conversation]||[]).map(m=>read.has(m.id)?{...m,readAt:read.get(m.id)!}:m)}));
  clearReadBadges(new Set(read.keys()));
 }
 const [loginBusy,setLoginBusy]=useState(false),[user,setUser]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState('');
 const [inviteToken,setInviteToken]=useState(currentInvite);
 const [canInvite,setCanInvite]=useState(false);
 const [generatedInvite,setGeneratedInvite]=useState<GeneratedInvite|null>(null);
 const [inviteBusy,setInviteBusy]=useState(false),[inviteError,setInviteError]=useState('');
 const inviteTrigger=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
   const receive=()=>{const code=currentInvite();if(code){setInviteToken(code);setSignup(true);window.history.replaceState(null,'',window.location.pathname+window.location.search);}};
   receive();window.addEventListener('hashchange',receive);return()=>window.removeEventListener('hashchange',receive);
 },[]);
 async function generateInvite(){
   if(inviteBusy||!canInvite)return;
   setInviteBusy(true);setInviteError('');
   try{setGeneratedInvite(await api<GeneratedInvite>('invitations','POST'));}
   catch(e){setInviteError(e instanceof ApiError&&e.status===429?'Today’s invite limit is reached.':'Couldn’t generate an invite. Try again.');}
   finally{setInviteBusy(false);}
 }
 function closeInvite(){setGeneratedInvite(null);requestAnimationFrame(()=>inviteTrigger.current?.focus());}
 const [signup,setSignup]=useState(()=>Boolean(currentInvite())),[confirmPassword,setConfirmPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[showConfirmation,setShowConfirmation]=useState(false);
 const [loading,setLoading]=useState(false),[historyError,setHistoryError]=useState('');const [busyOlder,setBusyOlder]=useState(false);
 const socket=useRef<ClientSocket|null>(null), active=useRef<Conversation|null>(null), feed=useRef<HTMLDivElement|null>(null), bottom=useRef<HTMLDivElement|null>(null);const generation=useRef(0);
 const reset=()=>{setCanInvite(false);setGeneratedInvite(null);setInviteError('');setChoosingAvatar(false);generation.current++;active.current=null;setMe(null);setPeople([]);setSelected(null);setMessages({});setPending({});setDrafts({});setCursor(null);setChosenFiles({});setEmojiOpen(false);setUploadError('');unreadRef.current={};setUnread({});receivedIds.current.clear();};
 const change=(id:string,ms:Message[])=>setMessages(m=>({...m,[id]:fold(m[id]||[],ms)}));
 const putPending=(id:string,v:Pending,remove=false)=>setPending(cur=>({...cur,[id]:remove?(cur[id]||[]).filter((i:Pending)=>i.id!==v.id):[...(cur[id]||[]).filter((i:Pending)=>i.id!==v.id),v]}));
 useEffect(()=>{document.addEventListener('pointerdown',unlockAudio);document.addEventListener('keydown',unlockAudio);return()=>{document.removeEventListener('pointerdown',unlockAudio);document.removeEventListener('keydown',unlockAudio);};},[]);
 useEffect(()=>{api<SessionPayload>('session').then(x=>{setMe(x.user);setCanInvite(Boolean(x.canInvite));}).catch(()=>{}).finally(()=>setBoot(false));},[]);
 useEffect(()=>{
   if(!me)return;const who=me.id;const c=(window as unknown as SocketWindow).io({autoConnect:false,transports:['websocket']});socket.current=c;
   c.on('connect',()=>{setOnline(navigator.onLine);if(active.current)void refresh(active.current.id);});
   const offline=()=>setOnline(false); const back=()=>{if(c.connected){setOnline(true);if(active.current)void refresh(active.current.id);}else c.connect();};
   window.addEventListener('offline',offline);window.addEventListener('online',back);
   c.on('disconnect',()=>setOnline(false));c.on('connect_error',e=>{setOnline(false);if(e?.data?.code==='UNAUTHENTICATED'){reset();setError('Your session ended. Sign in again.');}});
   c.on('session:ended',()=>{reset();setError('Your session ended. Sign in again.');});
   c.on('presence:snapshot',(x:Person[])=>{
    setPeople(x);const own=x.find(p=>p.id===who);
    if(own)setMe(current=>current?.id===own.id&&current.avatarId!==own.avatarId?{...current,avatarId:own.avatarId}:current);
   });
   c.on('profile:changed',updateProfile);
   c.on('message:new',(msg:Message)=>{change(msg.conversationId,[msg]);if(msg.authorId!==who){
    c.emit('message:received',{messageId:msg.id});
    if(!receivedIds.current.has(msg.id)){
     receivedIds.current.add(msg.id);
     if(receivedIds.current.size>2048){const first=receivedIds.current.values().next().value;if(first)receivedIds.current.delete(first);}
     const previous=unreadRef.current[msg.authorId];
     const next={...unreadRef.current,[msg.authorId]:new Set([...(previous||[]),msg.id])};
     unreadRef.current=next;setUnread(next);
     if(active.current?.id!==msg.conversationId&&!previous)playChime();
    }
   }if(active.current?.id===msg.conversationId&&(!feed.current||feed.current.scrollHeight-feed.current.scrollTop-feed.current.clientHeight<150))requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}));});
   c.on('message:delivered',({conversationId,messageId})=>setMessages(x=>({...x,[conversationId]:(x[conversationId]||[]).map((m:Message)=>m.id===messageId?{...m,deliveryStatus:'delivered'}:m)})));
   c.on('message:read',r=>applyReads([r]));
   c.connect();return()=>{window.removeEventListener('offline',offline);window.removeEventListener('online',back);c.disconnect();socket.current=null;setOnline(false);};
 },[me?.id]);
 function resetPasswords(){setPassword('');setConfirmPassword('');setShowPassword(false);setShowConfirmation(false);}
 function switchForm(){if(signup)setInviteToken(null);setSignup(!signup);resetPasswords();setError('');}
 async function authenticate(e:import('react').FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');
  if(signup&&Array.from(password).length<6){setError('Password must have at least 6 characters.');return;}
  if(signup&&password!==confirmPassword){setError('Passwords do not match.');return;}
  setLoginBusy(true);
  try{
   const data=await api<SessionPayload>(signup?'accounts':'session','POST',signup?{username:user,password,confirmPassword,...(inviteToken?{inviteToken}:{})}:{username:user,password});
   setMe(data.user);setCanInvite(Boolean(data.canInvite));setInviteToken(null);setSignup(false);resetPasswords();
  }catch(e){
   if(e instanceof ApiError&&e.status===429)setError(e.message);
   else if(signup&&e instanceof ApiError&&e.status===409)setError('That username is already taken.');
   else if(signup&&e instanceof ApiError&&[400,404].includes(e.status))setError(inviteToken?'This invitation is unavailable. Ask for a new link or check your details.':'Check the username and password.');
   else if(!signup&&e instanceof ApiError&&e.status===401)setError('Invalid username or password.');
   else setError(signup?'Could not create your account. Try again.':'Could not sign in. Try again.');
  }finally{setLoginBusy(false);}
 }
 async function logout(){try{await api('session','DELETE');}finally{reset();setUser('');setError('');}}
 async function refresh(id:string){try{const h=await api<HistoryPayload>('conversations/'+id+'/messages');change(id,h.messages);clearReadBadges(new Set(h.messages.filter(m=>m.readAt).map(m=>m.id)));if(active.current?.id===id){setCursor(h.nextCursor);setHistoryError('');}return true;}catch(e){if(active.current?.id===id)setHistoryError(e instanceof ApiError&&e.status===404?'Conversation not found':'Couldn’t load messages');return false;}}
 function goHome(){
  generation.current++;
  active.current=null;
  setSelected(null);setLoading(false);setCursor(null);setBusyOlder(false);
  setHistoryError('');setUploadError('');setEmojiOpen(false);
 }
 async function open(p:Person){const token=++generation.current;setEmojiOpen(false);setUploadError('');setLoading(true);setHistoryError('');setCursor(null);try{const c=await api<{id:string}>('conversations/direct','POST',{recipientId:p.id});if(token!==generation.current)return;const next={id:c.id,person:p};active.current=next;setSelected(next);await refresh(c.id);if(token===generation.current)queueMicrotask(()=>bottom.current?.scrollIntoView({block:'nearest'}));}catch(e){if(token===generation.current)setHistoryError(e instanceof ApiError&&e.status===404?'Conversation not found':'Couldn’t load messages');}finally{if(token===generation.current)setLoading(false);}}
 async function older(){if(!selected)return;const id=selected.id, before=feed.current?.scrollHeight||0;if(!cursor||busyOlder)return;setBusyOlder(true);try{const h=await api<HistoryPayload>('conversations/'+id+'/messages?cursor='+encodeURIComponent(cursor));change(id,h.messages);if(active.current?.id===id)setCursor(h.nextCursor);requestAnimationFrame(()=>{if(feed.current&&active.current?.id===id)feed.current.scrollTop=feed.current.scrollHeight-before;});}catch{if(active.current?.id===id)setHistoryError('Couldn’t load messages');}finally{setBusyOlder(false);}}
 function dispatch(id:string,p:Pending){
   const c=socket.current;if(!c?.connected){putPending(id,{...p,state:'unconfirmed'});return;}
   putPending(id,{...p,state:'sending'});
   if(p.file){
    void uploadMessage(id,p).then(m=>{change(id,[m]);putPending(id,p,true);if(active.current?.id===id)requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}));})
     .catch(()=>putPending(id,{...p,state:'failed'}));return;
   }
   c.timeout(5500).emit('message:send',{conversationId:id,sendId:p.id,text:p.text},(err,out)=>{
    if(err||!out?.ok){putPending(id,{...p,state:err?'unconfirmed':'failed'});return;}
    change(id,[out.message]);putPending(id,p,true);if(active.current?.id===id)requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:'nearest'}));
   });
 }
 function send(e:import('react').FormEvent<HTMLFormElement>){
  e.preventDefault();const id=selected?.id;if(!id||!online)return;
  const text=drafts[id]||'',file=chosenFiles[id];if(!text.trim()&&!file)return;
  setDrafts(d=>({...d,[id]:''}));setChosenFiles(f=>({...f,[id]:undefined}));setEmojiOpen(false);setUploadError('');
  dispatch(id,{id:crypto.randomUUID(),text,state:'sending',file});
 }
 function chooseFile(e:import('react').ChangeEvent<HTMLInputElement>){
  const file=e.currentTarget.files?.[0],id=selected?.id;e.currentTarget.value='';
  if(!file||!id)return;
  if(!attachmentTypes.includes(file.type)||file.size>attachmentLimit||file.size===0){setUploadError('Choose a JPG, PNG, WebP, or PDF file up to 5 MB.');return;}
  setUploadError('');setChosenFiles(f=>({...f,[id]:file}));
 }
 function addEmoji(emoji:string){
  const id=selected?.id;if(!id)return;
  const start=draftInput.current?.selectionStart??(drafts[id]||'').length;
  const end=draftInput.current?.selectionEnd??start;
  const old=drafts[id]||'',text=old.slice(0,start)+emoji+old.slice(end);
  if(text.length<=4000)setDrafts(d=>({...d,[id]:text}));setEmojiOpen(false);
  requestAnimationFrame(()=>{draftInput.current?.focus();draftInput.current?.setSelectionRange(start+emoji.length,start+emoji.length);});
 }
 const version=document.querySelector<HTMLMetaElement>('meta[name=farilink-build]')?.content;
 const id=selected?.id;const contact=selected?people.find(x=>x.id===selected.person.id)||selected.person:null;
 const visibleMessages=id?messages[id]:undefined;
 useEffect(()=>{
  const root=feed.current,c=socket.current;
  if(!id||!me||!root||!online||!c?.connected||loading||generatedInvite||choosingAvatar)return;
  const unreadIds=new Set((visibleMessages||[]).filter(m=>m.authorId!==me.id&&!m.readAt).map(m=>m.id));
  if(!unreadIds.size)return;
  const seen=new Set<string>();
  let timer:ReturnType<typeof setTimeout>|undefined;
  let inflight=false,stopped=false;
  function schedule(ms:number){if(!stopped&&!timer)timer=setTimeout(flush,ms);}
  function flush(){
   timer=undefined;
   if(stopped||inflight||document.visibilityState!=='visible'||!c?.connected||active.current?.id!==id||!id)return;
   const messageIds=[...seen].filter(x=>unreadIds.has(x)).slice(0,50);
   if(!messageIds.length)return;
   inflight=true;
   c.timeout(5500).emit('message:read',{conversationId:id,messageIds},(err,result)=>{
    inflight=false;
    if(stopped)return;
    if(!err&&result?.ok){
     for(const messageId of messageIds)unreadIds.delete(messageId);
     applyReads(result.receipts||[]);
     schedule(25);
    }else schedule(1500);
   });
  }
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    const messageId=(entry.target as HTMLElement).dataset.messageId!;
    if(entry.intersectionRatio>0)seen.add(messageId);else seen.delete(messageId);
   }
   schedule(25);
  },{root});
  const targets=Array.from(root.querySelectorAll<HTMLElement>('[data-message-id]')).filter(node=>unreadIds.has(node.dataset.messageId!));
  const visibility=()=>{
   seen.clear();
   observer.disconnect();
   if(document.visibilityState==='visible')targets.forEach(node=>observer.observe(node));
  };
  document.addEventListener('visibilitychange',visibility);visibility();
  return ()=>{stopped=true;observer.disconnect();clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};
 },[id,me?.id,online,loading,generatedInvite,choosingAvatar,visibleMessages]);
 if(boot)return el('main','shell',el('div','center','Opening Firelink…'));
 if(!me)return el('main','shell login',
  el('section','intro',el('div','login-wordmark wordmark-name','Firelink Community'),
  el('div','lede',el('p','eyebrow','Private messaging'),h('h1',null,'A quiet place',h('br'),'to talk.'),el('p','muted','See who’s online and start a private conversation.'))),
  h('form',{className:'login-card',onSubmit:authenticate},
   h('h2',null,signup?'Create account':'Sign in'),
   el('p','muted',signup?(inviteToken?'Choose a username and password for your invitation.':'Create an account for this local demo.'):'Sign in to your Firelink account.'),
   h('label',null,'Username',h('input',{name:'username',required:true,autoComplete:'username',maxLength:64,placeholder:signup?'Choose a username':'Enter your username',value:user,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>setUser(e.currentTarget.value)})),
   h(PasswordField,{field:'password',label:'Password',value:password,change:setPassword,visible:showPassword,toggle:()=>setShowPassword(v=>!v),signup}),
   signup?el('small','muted password-hint','At least 6 characters.'):null,
   signup?h(PasswordField,{field:'confirmPassword',label:'Confirm password',value:confirmPassword,change:setConfirmPassword,visible:showConfirmation,toggle:()=>setShowConfirmation(v=>!v),signup}):null,
   error?h('p',{className:'alert',role:'alert'},error):null,
   h('button',{type:'submit',disabled:loginBusy},loginBusy?(signup?'Creating account…':'Signing in…'):(signup?'Create account':'Sign in')),
   (localSignup||inviteToken)?h('button',{type:'button',className:'quiet signup-link',disabled:loginBusy,onClick:switchForm},signup?'Back to sign in':'New here? Sign up'):null));

 return el('main','shell layout'+(contact?' chat-open':''),
  el('aside','sidebar',
   el('div','sidebar-wordmark',el('span','wordmark-name','Firelink Community')),
   phone&&!contact?h(Shrine):null,
   h('nav',{className:'sidebar-nav','aria-label':'Chat navigation'},h('button',{type:'button',className:'home-link','aria-current':selected?undefined:'page',onClick:goHome},h(HomeIcon),el('span','home-label','Home'))),
   h('h1',{className:'mobile-list-title',ref:mobileList,tabIndex:-1},'Conversations'),
   h('h2',{className:'section-heading'},'People'),
   !online?h('p',{className:'mobile-home-alert',role:'status'},'Reconnecting…'):null,
   !contact&&loading?h('p',{className:'mobile-home-alert',role:'status'},'Opening conversation…'):null,
   !contact&&historyError?h('p',{className:'mobile-home-alert',role:'alert'},historyError):null,
   !people.some(p=>p.id!==me.id&&p.online)?el('p','mobile-home-alert','No one is online yet.'):null,
  ...people.filter((p:Person)=>p.id!==me.id).map((p:Person)=>h('button',{key:p.id,type:'button',className:'person '+(contact?.id===p.id?'selected':''),disabled:!p.online&&contact?.id!==p.id&&!unread[p.id],onClick:()=>open(p)},h(Portrait,{account:p}),el('span','person-name',p.name,el('small','person-presence',el('i',p.online?'dot live':'dot'),p.online?'Online':'Offline')),unread[p.id]?el('span','unread-badge','New'):null)),
  canInvite?h('button',{type:'button',className:'quiet invite-trigger',ref:inviteTrigger,disabled:inviteBusy,onClick:generateInvite},inviteBusy?'Generating…':'Generate invite'):null,
  inviteError?h('p',{role:'alert',className:'alert'},inviteError):null,
  el('div','identity',h(Portrait,{account:me}),el('span','person-name',me.name,el('span','screen-reader',online?'Signed in':'Reconnecting'),h('button',{className:'change-avatar',ref:changeAvatar,type:'button',onClick:()=>setChoosingAvatar(true)},'Change avatar')),h('button',{type:'button',className:'quiet sign-out',onClick:logout},'Sign out')),version?el('footer','release-label',version):null),
  generatedInvite?h(InviteLink,{invite:generatedInvite,onClose:closeInvite}):null,
  choosingAvatar?h(AvatarPicker,{account:me,onClose:closeAvatar,onSaved:updateProfile}):null,
  el('section','conversation',
    contact?el('header','chat-head',
      h('button',{type:'button',className:'mobile-back quiet','aria-label':'Back to conversations',onClick:()=>{goHome();requestAnimationFrame(()=>mobileList.current?.focus({preventScroll:true}));}},'‹'),
      h(Portrait,{account:contact}),el('div','partner',h('h1',{ref:mobileTitle,tabIndex:-1},contact.name),el('small','muted','Private conversation')),el('span','presence',el('i',contact.online?'dot live':'dot'),contact.online?'Online':'Offline')):el('header','chat-head home-header'),
    !contact&&!phone&&!historyError&&!loading?h(Shrine):h('div',{className:'desk',ref:feed,onScroll:()=>{const pane=feed.current;if(pane&&pane.scrollTop<24&&pane.scrollHeight>pane.clientHeight+30&&cursor&&!busyOlder)void older();}},
      !online?h('div',{className:'alert',role:'status'},'Reconnecting… Your draft is kept.'):null,
      historyError?h('div',{className:'center',role:'alert'},historyError,id?h('button',{type:'button',onClick:()=>refresh(id)},'Try again'):null):null,
      loading?h('div',{className:'history-loading',role:'status'},'Loading messages…'):null,
      !id&&!historyError&&!loading?el('section','center home-card',el('p','home-eyebrow','Private chat'),h('h1',null,people.some(p=>p.id!==me.id&&p.online)?'Start a conversation':'No one is online'),el('p','muted',people.some(p=>p.id!==me.id&&p.online)?'Select someone who’s online in the People list.':'People will appear as online when they connect.')):null,
      id?el('div','timeline',cursor?h('button',{type:'button',className:'older quiet',onClick:older,disabled:busyOlder},busyOlder?'Loading…':'Load older messages'):null,
        el('div','day','TODAY'),...((messages[id]||[]) as Message[]).map(m=>h('div',{key:m.id,className:'message '+(m.authorId===me.id?'out':''),'data-message-id':m.id},messageText(m.text),m.attachment?h(MessageAttachment,{key:m.id,url:'/api/conversations/'+id+'/attachments/'+m.id,name:m.attachment.name,mimeType:m.attachment.mimeType}):null,el('small','stamp',dt(m.createdAt)+(m.authorId===me.id?' · '+(m.readAt?'Read':m.deliveryStatus==='delivered'?'Delivered':'Saved · awaiting delivery'):'') ))),
        ...((pending[id]||[]) as Pending[]).map(p=>h('div',{key:p.id,className:'message out pending'},messageText(p.text),p.file?el('div','sent-file',h(ComposerIcon,{kind:'clip'}),el('span','file-name',p.file.name)):null,el('small','stamp',p.state==='sending'?(p.file?'Uploading…':'Sending…'):p.state==='failed'?(p.file?'Couldn’t upload':'Couldn’t send'):'Send not confirmed'),p.state!=='sending'?h('button',{type:'button',className:'quiet',disabled:!online,onClick:()=>dispatch(id,p)},'Try again'):null)),
      h('div',{ref:bottom,'aria-hidden':true})):null),
    id?h('form',{className:'composer composer-polish',onSubmit:send,onKeyDown:(e:import('react').KeyboardEvent<HTMLFormElement>)=>{if(e.key==='Escape'&&emojiOpen){setEmojiOpen(false);draftInput.current?.focus();}}},
      uploadError?h('p',{role:'alert',className:'alert attachment-error'},uploadError):null,
      chosenFiles[id]?el('div','attachment-draft',h(ComposerIcon,{kind:'clip'}),el('span','file-name',chosenFiles[id]?.name),h('button',{type:'button',className:'quiet',onClick:()=>setChosenFiles(f=>({...f,[id]:undefined}))},'Remove')):null,
      emojiOpen?h(EmojiPicker,{insert:addEmoji}):null,
      el('div','composer-tools',h('button',{type:'button',className:'quiet','aria-label':'Choose emoji','aria-expanded':emojiOpen,onClick:()=>setEmojiOpen(v=>!v)},h(ComposerIcon,{kind:'emoji'})),
        h('button',{type:'button',className:'quiet','aria-label':'Attach file',onClick:()=>fileInput.current?.click()},h(ComposerIcon,{kind:'clip'})),
        h('input',{type:'file',hidden:true,ref:fileInput,accept:attachmentTypes.join(','),onChange:chooseFile})),
      h('input',{ref:draftInput,value:drafts[id]||'',placeholder:'Write a message…','aria-label':'Message',maxLength:4000,onChange:(e:import('react').ChangeEvent<HTMLInputElement>)=>{const text=e.currentTarget.value;setDrafts(d=>({...d,[id]:text}));}}),
      h('button',{type:'submit',disabled:!online||(!chosenFiles[id]&&!(drafts[id]||'').trim())},'Send'),
      el('small','hint',online?'Private to you and '+(contact?.name??'your contact'):'Send manually when the connection returns.'),
      el('div','keys',el('kbd','key','Tab'),' Move focus  ',el('kbd','key','Enter'),' Activate')):null));
}
const root=document.getElementById('root');
if(root)createRoot(root).render(h(App));
