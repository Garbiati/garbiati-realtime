import type {FastifyInstance} from 'fastify';
import {arg,query} from '../../db.ts';
import {session} from '../identity/index.ts';
import {type Person,type Input,type Message,fail,uuid} from '../contracts.ts';

type Conversation={id:string;a:string;b:string};
type ConversationSummary={id:string;personId:string;name:string;lastActivity:string};
type CursorQuery={cursor?:string};

const encCursor=(a:string,b:string)=>Buffer.from(JSON.stringify([a,b])).toString('base64url');
function cursor(s:unknown):[string,string]|null{if(typeof s!=='string'||s.length>250)return null;try{const [at,id]=JSON.parse(Buffer.from(s,'base64url').toString());return typeof at==='string'&&Number.isFinite(Date.parse(at))&&uuid(id)?[at,id]:null;}catch{return null;}}
export async function authorize(id:unknown,user:string){if(!uuid(id))return null;return query<Conversation|null>("select row_to_json(c) from (select id,a,b from conversations where id="+arg(1)+"::uuid and "+arg(2)+"::uuid in (a,b)) c",id,user);}
export const msgCols="id,conversation_id as \"conversationId\",author_id as \"authorId\",body as text,created_at as \"createdAt\",case when delivered_at is not null then 'delivered' else 'saved' end as \"deliveryStatus\", read_at as \"readAt\"";

export const attachmentColumn="(select json_build_object('name',ma.file_name,'mimeType',ma.mime_type,'size',octet_length(ma.file_bytes)) from message_attachments ma where ma.message_id=m.id) as attachment";

export function registerConversations(web:FastifyInstance,all:Person[]) {
web.get<{Querystring:CursorQuery}>('/api/conversations',async(req,reply)=>{
 const s=await session(req.headers.cookie);if(!s)return fail(reply,401,'Sign in again');
 const raw=req.query.cursor,c=raw?cursor(raw):null;if(raw&&!c)return fail(reply,400,'Request failed');
 const q="select coalesce(json_agg(row_to_json(t)),'[]') from (select c.id,u.id as \"personId\",u.display_name as name,c.last_activity as \"lastActivity\" from conversations c join users u on u.id=case when c.a="+arg(1)+"::uuid then c.b else c.a end where "+arg(1)+"::uuid in (c.a,c.b)"+(c?" and (c.last_activity,c.id)<("+arg(2)+"::timestamptz,"+arg(3)+"::uuid)":"")+" order by c.last_activity desc,c.id desc limit 31)t";
 const rows=await query<ConversationSummary[]>(q,s.id,...(c||[]));const more=rows.length>30;if(more)rows.pop();const last=rows.at(-1);
 return {conversations:rows,nextCursor:more&&last?encCursor(last.lastActivity,last.id):null};
});
web.post<{Body:Input}>('/api/conversations/direct',async(req,reply)=>{
 const s=await session(req.headers.cookie);if(!s)return fail(reply,401,'Sign in again');
 const other=req.body?.recipientId;if(!uuid(other)||other===s.id||!all.some(x=>x.id===other))return fail(reply,404,'Conversation not found');
 const item=await query<Message|null>("with x as (insert into conversations(a,b) values(least("+arg(1)+"::uuid,"+arg(2)+"::uuid),greatest("+arg(1)+"::uuid,"+arg(2)+"::uuid)) on conflict(a,b) do update set a=excluded.a returning id) select row_to_json(x) from x",s.id,other);
 return item;
});
web.get<{Params:{id:string};Querystring:CursorQuery}>('/api/conversations/:id/messages',async(req,reply)=>{
 const s=await session(req.headers.cookie);if(!s)return fail(reply,401,'Sign in again');if(!await authorize(req.params.id,s.id))return fail(reply,404,'Conversation not found');
 const raw=req.query.cursor,c=raw?cursor(raw):null;if(raw&&!c)return fail(reply,400,'Request failed');
 const out=await query<Message[]>("select coalesce(json_agg(row_to_json(m)),'[]') from (select "+msgCols+", "+attachmentColumn+" from messages m where conversation_id="+arg(1)+"::uuid"+(c?" and (created_at,id)<("+arg(2)+"::timestamptz,"+arg(3)+"::uuid)":"")+" order by created_at desc,id desc limit "+(c?31:11)+") m",req.params.id,...(c||[]));
 const more=out.length>(c?30:10);if(more)out.pop();const oldest=out.at(-1);return {messages:out.reverse(),nextCursor:more&&oldest?encCursor(oldest.createdAt,oldest.id):null};
});
}
