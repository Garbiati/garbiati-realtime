import Fastify from 'fastify';
import {Server} from 'socket.io';
import {readFile} from 'node:fs/promises';
import {query} from './db.ts';
import {fail,payload,type Person} from './backend/contracts.ts';
import {registerIdentity} from './backend/identity/index.ts';
import {registerConversations} from './backend/conversations/index.ts';
import {registerAttachments} from './backend/attachments/index.ts';
import {registerPresence} from './backend/presence/index.ts';
const port=Number(process.env.PORT||4173), origin=process.env.APP_ORIGIN||'http://localhost:'+port;
const listen=process.env.LISTEN_HOST||'127.0.0.1';
const web=Fastify({logger:false,bodyLimit:24000});
const io=new Server(web.server,{maxHttpBufferSize:22000,allowRequest:(req,cb)=>cb(null,req.headers.origin===origin),transports:['websocket'],serveClient:true});
const files={'/assets/emoji-17.json':['assets/emoji-17.json','application/json; charset=utf-8'],'/assets/emoji-license.txt':['assets/emoji-license.txt','text/plain; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8'],'/client.js':['client.js','application/javascript; charset=utf-8'],'/assets/gothic-arch.webp':['assets/gothic-arch.webp','image/webp'],'/assets/cinzel.woff':['assets/cinzel.woff','font/woff'],'/assets/inter.woff':['assets/inter.woff','font/woff']};
for(const [url,[path,mime]] of Object.entries(files)){web.get(url,async(_req,reply)=>reply.type(mime).send(await readFile(new URL('app/public/'+path,import.meta.url))));}
web.addHook('onSend',async(_req,reply,payload)=>{reply.header('X-Content-Type-Options','nosniff');reply.header('Referrer-Policy','no-referrer');reply.header('Content-Security-Policy',"default-src 'self'; img-src 'self'; connect-src 'self' "+origin.replace(/^http/,'ws')+"; frame-ancestors 'none'");return payload;});
web.addHook('preHandler',async(req,reply)=>{if(req.url.startsWith('/api/')&&!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin)return fail(reply,403,'Request refused');});
web.setErrorHandler((err,req,reply)=>{const error=payload(err);console.error(JSON.stringify({event:'http:error',code:typeof error.code==='string'?error.code:'internal',requestId:req.id}));fail(reply,error.statusCode===413?413:error.statusCode===415?415:error.statusCode===400?400:500,'Request failed');});
const all=await query<Person[]>("select coalesce(json_agg(row_to_json(x)),'[]') from (select id,display_name as name from users order by display_name)x");
if(await query("select count(*)::int from schema_migrations where version=2")!==1)throw new Error('Setup is not ready');
web.get('/api/health',async()=>({ready:await query('select to_json(true)')===true}));

const {disconnectSession,publish}=registerPresence(io,all);
registerIdentity(web,disconnectSession,account=>all.push(account),origin);
registerConversations(web,all);
registerAttachments(web,publish);
await web.listen({host:listen,port});console.log('Garbiati Realtime ready at '+origin);
