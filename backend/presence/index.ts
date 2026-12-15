import type {Server} from 'socket.io';
import {arg,query} from '../../db.ts';
import {session,type Session} from '../identity/index.ts';
import {authorize,msgCols} from '../conversations/index.ts';
import type {ReadReceipt} from '../../shared/chat-contract.ts';
import {type Person,type Message,uuid,payload} from '../contracts.ts';

type Receipt=Pick<Message,'id'|'conversationId'|'authorId'|'createdAt'>;
type SocketReply=(payload:{ok:boolean;code?:string;message?:Message})=>void;

export function registerPresence(io:Server,all:Person[]) {
const recvWindow=10000;
const live=new Map<string,Set<string>>();const tracking=new Map<string,{targets:Set<string>;seen:Set<string>}>();
const log=(event:string,details:Record<string,unknown>={})=>console.log(JSON.stringify({event,...details}));
function setPresence(){io.emit('presence:snapshot',all.map(u=>({...u,online:(live.get(u.id)?.size||0)>0})));}
function publish(m:Message,recipient:string){
 const targets=new Set(live.get(recipient)||[]);const messageId=m.id;tracking.set(messageId,{targets,seen:new Set()});
 const t=setTimeout(()=>{const row=tracking.get(messageId);if(row){for(const sid of row.targets)if(!row.seen.has(sid))log('delivery:no_ack',{messageId,connectionId:sid});}setTimeout(()=>tracking.delete(messageId),60000).unref();},recvWindow);t.unref();
 const {id,conversationId,authorId,text,createdAt,attachment}=m;
 io.to('u:'+recipient).to('u:'+authorId).emit('message:new',{id,conversationId,authorId,text,createdAt,...(attachment?{attachment}:{})});
}
io.use(async(socket,next)=>{try{const s=await session(socket.request.headers.cookie);if(!s){const e=Object.assign(new Error('Sign in again'),{data:{code:'UNAUTHENTICATED'}});return next(e);}socket.data.user=s;next();}catch{next(new Error('Service unavailable'));}});
io.on('connection',async s=>{
 const auth=s.data.user as Session;const tokenHash=auth.sid;
 await s.join(['u:'+auth.id,'s:'+tokenHash]);
 const own=live.get(auth.id)||new Set<string>();own.add(s.id);live.set(auth.id,own);setPresence();
 const tm=setTimeout(()=>{s.emit('session:ended');s.disconnect(true);},Math.max(0,Date.parse(auth.expires)-Date.now()));tm.unref();
 s.on('disconnect',()=>{clearTimeout(tm);own.delete(s.id);if(!own.size)live.delete(auth.id);setPresence();});
 s.on('message:send',async(value:unknown,ack:SocketReply=()=>{})=>{
  if(typeof ack!=='function')return;const p=payload(value);
  try{
   if(!await session(s.request.headers.cookie)){ack({ok:false,code:'UNAUTHENTICATED'});return;}
   if(!uuid(p.conversationId)||!uuid(p.sendId)||typeof p.text!=='string'||!p.text.trim()||p.text.length>4000||p.text.includes('\0')){ack({ok:false,code:'INVALID'});return;}
   const c=await authorize(p.conversationId,auth.id);if(!c){ack({ok:false,code:'NOT_FOUND'});return;}
   const recipient=c.a===auth.id?c.b:c.a;
   let m=await query<Message|null>("with x as (insert into messages(conversation_id,author_id,send_id,body) values("+arg(1)+"::uuid,"+arg(2)+"::uuid,"+arg(3)+"::uuid,"+arg(4)+") on conflict(author_id,send_id) do nothing returning "+msgCols+"), touched as (update conversations set last_activity=greatest(last_activity,x.\"createdAt\") from x where conversations.id=x.\"conversationId\") select row_to_json(x) from x",c.id,auth.id,p.sendId,p.text);
   const fresh=!!m;
   if(!m){m=await query<Message|null>("select row_to_json(m) from (select "+msgCols+" from messages where author_id="+arg(1)+"::uuid and send_id="+arg(2)+"::uuid and not exists (select 1 from message_attachments a where a.message_id=messages.id)) m",auth.id,p.sendId);
    if(!m||m.conversationId!==c.id||m.text!==p.text){ack({ok:false,code:'CONFLICT'});return;}}
   if(!m)return;
   ack({ok:true,message:m});
   if(fresh)publish(m,recipient);
  }catch{log('message:save_error');ack({ok:false,code:'FAILED'});}
 });
 s.on('message:read',async(value:unknown,ack:unknown)=>{
  if(typeof ack!=='function')return;
  const p=payload(value), ids=p.messageIds;
  if(!uuid(p.conversationId)||!Array.isArray(ids)||ids.length<1||ids.length>50||!ids.every(uuid)){ack({ok:false});return;}
  try {
   if(!await session(s.request.headers.cookie)){ack({ok:false});return;}
   const rows=await query<(ReadReceipt & {authorId:string;fresh:boolean})[]>(
    `with eligible as (
      select m.id,m.conversation_id,m.author_id,m.read_at from messages m
      join conversations c on c.id=m.conversation_id
      where c.id=${arg(1)}::uuid and ${arg(2)}::uuid in (c.a,c.b)
      and m.author_id<>${arg(2)}::uuid and m.id=any(${arg(3)}::uuid[])
    ), saved as (
      update messages m set read_at=clock_timestamp() from eligible e
      where m.id=e.id and m.read_at is null
      returning m.id,m.conversation_id,m.author_id,m.read_at
    ) select coalesce(json_agg(row_to_json(r)),'[]') from (
      select id as "messageId",conversation_id as "conversationId",author_id as "authorId",read_at as "readAt",true as fresh from saved
      union all
      select id,conversation_id,author_id,read_at,false from eligible where read_at is not null
    ) r`,p.conversationId,auth.id,'{'+[...new Set(ids)].join(',')+'}');
   for(const {messageId,conversationId,readAt,authorId,fresh} of rows){
    if(fresh)io.to('u:'+authorId).to('u:'+auth.id).emit('message:read',{messageId,conversationId,readAt});
   }
   ack({ok:true,receipts:rows.map(({messageId,conversationId,readAt})=>({messageId,conversationId,readAt}))});
  }catch{ack({ok:false});}
 });
 s.on('message:received',async(value:unknown,ack?:SocketReply)=>{const p=payload(value);const done=typeof ack==='function'?ack:()=>{};try{
   if(!uuid(p.messageId)||!await session(s.request.headers.cookie)){done({ok:false});return;}
   const row=await query<Receipt|null>("select row_to_json(x) from (select m.id,m.conversation_id as \"conversationId\",m.author_id as \"authorId\",m.created_at as \"createdAt\" from messages m join conversations c on m.conversation_id=c.id where m.id="+arg(1)+"::uuid and m.author_id<>"+arg(2)+"::uuid and "+arg(2)+"::uuid in (c.a,c.b))x",p.messageId,auth.id);
   if(!row){done({ok:false});return;}const t=tracking.get(row.id);if(!t?.seen.has(s.id)){t?.seen.add(s.id);log(Date.now()<=Date.parse(row.createdAt)+recvWindow?'delivery:ack':'delivery:late',{messageId:row.id,connectionId:s.id});}
   const updated=await query("with x as (update messages set delivered_at=clock_timestamp() where id="+arg(1)+"::uuid and delivered_at is null and clock_timestamp()<=created_at+interval '10 seconds' returning id) select count(*)::int from x",row.id);
   if(updated){io.to('u:'+row.authorId).to('u:'+auth.id).emit('message:delivered',{conversationId:row.conversationId,messageId:row.id});}
   done({ok:true});
  }catch{done({ok:false});}});
});

async function disconnectSession(id:string) {
 io.to('s:'+id).emit('session:ended');
 await io.in('s:'+id).disconnectSockets(true);
}
function updateProfile(account:Person){
 const listed=all.find(u=>u.id===account.id);
 if(listed)listed.avatarId=account.avatarId;
 io.emit('profile:changed',account);
}
return {disconnectSession,publish,updateProfile};
}
