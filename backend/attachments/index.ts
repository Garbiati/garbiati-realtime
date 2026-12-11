import type { FastifyInstance } from 'fastify';
import { arg, query } from '../../db.ts';
import { type Attachment, MAX_ATTACHMENT_BYTES } from '../../shared/chat-contract.ts';
import { fail, payload, uuid, type Message } from '../contracts.ts';
import { authorize, msgCols, attachmentColumn } from '../conversations/index.ts';
import { session } from '../identity/index.ts';
import { createHash } from 'node:crypto';

type Download = Attachment & { bytes: string };
type Existing = Message & { sha256: string };
const mimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const png = Buffer.from([137,80,78,71,13,10,26,10]);
function matchesType(mime: string, bytes: Buffer) {
  if (mime === 'application/pdf') return bytes.subarray(0,5).toString('ascii') === '%PDF-';
  if (mime === 'image/png') return bytes.subarray(0,8).equals(png);
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return bytes.subarray(0,4).toString('ascii') === 'RIFF' && bytes.subarray(8,12).toString('ascii') === 'WEBP';
}
const metadataLimit = 32768;
function parseUpload(body: unknown) {
  if (!Buffer.isBuffer(body) || body.length < 6) return null;
  const len = body.readUInt32BE(0);
  if (len === 0 || len > metadataLimit || len + 4 >= body.length) return null;
  try { return {meta: payload(JSON.parse(body.subarray(4, 4 + len).toString('utf8'))), bytes: body.subarray(4 + len)}; }
  catch { return null; }
}
export function registerAttachments(web: FastifyInstance, publish: (m: Message, recipient: string) => void) {
  web.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: MAX_ATTACHMENT_BYTES + metadataLimit + 4 }, (_req, body, done) => done(null, body));
  web.post<{ Params: { id: string }; Body: Buffer }>('/api/conversations/:id/attachments',
    { bodyLimit: MAX_ATTACHMENT_BYTES + metadataLimit + 4 }, async (req, reply) => {
    const user = await session(req.headers.cookie);
    if (!user) return fail(reply,401,'Sign in again');
    const conversation = await authorize(req.params.id,user.id);
    if (!conversation) return fail(reply,404,'Conversation not found');
    const upload = parseUpload(req.body);
    if (!upload) return fail(reply,400,'Invalid attachment');
    const { meta: { name, sendId, mime, caption }, bytes } = upload;
    if (typeof name!=='string' || !name || name.length>180 || Array.from(name).some(c=>c.charCodeAt(0)<32 || c.charCodeAt(0)===127)
        || name.includes('/') || name.includes('\\') || !uuid(sendId) || typeof caption!=='string' || caption.length>4000 || caption.includes('\0')) {
      return fail(reply,400,'Invalid attachment');
    }
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length>MAX_ATTACHMENT_BYTES || typeof mime!=='string' || !mimeTypes.has(mime) || !matchesType(mime,bytes)) {
      return fail(reply,415,'Choose a JPG, PNG, WebP, or PDF file.');
    }
    const hash = createHash('sha256').update(bytes).digest('hex');
    const m = await query<Message|null>(
      "with x as (insert into messages(conversation_id,author_id,send_id,body) values("+arg(1)+"::uuid,"+arg(2)+"::uuid,"+arg(3)+"::uuid,"+arg(4)+") on conflict(author_id,send_id) do nothing returning "+msgCols+"), " +
      "a as (insert into message_attachments(message_id,file_name,mime_type,sha256,file_bytes) select x.id,"+arg(5)+","+arg(6)+","+arg(7)+",decode("+arg(8)+",'base64') from x returning message_id,file_name,mime_type,octet_length(file_bytes) as size), " +
      "touched as (update conversations set last_activity=greatest(last_activity,x.\"createdAt\") from x where conversations.id=x.\"conversationId\") " +
      "select row_to_json(z) from (select x.*, json_build_object('name',a.file_name,'mimeType',a.mime_type,'size',a.size) as attachment from x join a on a.message_id=x.id)z",
      conversation.id, user.id, sendId, caption, name, mime, hash, bytes.toString('base64'));
    if (m) {
      publish(m, conversation.a===user.id?conversation.b:conversation.a);
      return reply.code(201).send({ message:m });
    }
    const previous = await query<Existing|null>(
      "select row_to_json(x) from (select "+msgCols+", "+attachmentColumn+", a.sha256 from messages m join message_attachments a on a.message_id=m.id where m.author_id="+arg(1)+"::uuid and m.send_id="+arg(2)+"::uuid)x",
      user.id,sendId);
    if (!previous || previous.conversationId!==conversation.id || previous.text!==caption || previous.attachment?.name!==name ||
      previous.attachment.mimeType!==mime || previous.sha256!==hash) return fail(reply,409,'Attachment differs from the original send.');
    const {sha256: _hash, ...message}=previous;
    return { message };
  });
  web.get<{ Params: { id: string; messageId: string } }>('/api/conversations/:id/attachments/:messageId',async(req,reply)=>{
    const inline=(req.query as { preview?: string }).preview==='1';
    const user=await session(req.headers.cookie);
    if(!user)return fail(reply,401,'Sign in again');
    if(!uuid(req.params.messageId)||!await authorize(req.params.id,user.id))return fail(reply,404,'Conversation not found');
    const file=await query<Download|null>(
      "select row_to_json(x) from (select a.file_name as name, a.mime_type as \"mimeType\", octet_length(a.file_bytes) as size, encode(a.file_bytes,'base64') as bytes from message_attachments a join messages m on m.id=a.message_id where m.conversation_id="+arg(1)+"::uuid and m.id="+arg(2)+"::uuid and (not "+arg(3)+"::boolean or a.mime_type in ('image/jpeg','image/png','image/webp')))x",
      req.params.id,req.params.messageId,String(inline));
    if(!file)return fail(reply,404,'Attachment not found');
    if(inline)return reply.header('Content-Disposition','inline').header('X-Content-Type-Options','nosniff')
      .header('Cache-Control','private, no-store').type(file.mimeType).send(Buffer.from(file.bytes,'base64'));
    const name=encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
    return reply.header('Content-Disposition',"attachment; filename*=UTF-8''"+name)
      .header('Cache-Control','private, no-store').type('application/octet-stream').send(Buffer.from(file.bytes,'base64'));
  });
}
