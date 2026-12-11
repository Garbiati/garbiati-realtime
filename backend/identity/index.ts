import type {FastifyInstance} from 'fastify';
import {query,arg} from '../../db.ts';
import {digest,opaque,validPassword,readCookie,cookie} from '../../auth.ts';
import {fail,type Input,type Person} from '../contracts.ts';

export type Session=Person & {sid:string;expires:string};
type Credential=Person & {hash:string};
export async function session(header?:string){
 const token=readCookie(header);if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 return query<Session|null>("select row_to_json(a) from (select u.id,u.display_name as name,s.token_hash as sid,s.expires_at as expires from sessions s join users u on u.id=s.user_id where s.token_hash="+arg(1)+" and s.expires_at>clock_timestamp()) a",digest(token));
}

export function registerIdentity(web:FastifyInstance,disconnectSession:(id:string)=>Promise<void>) {
const attempts=new Map<string,{n:number;until:number}>();
web.get('/api/session',async(req,reply)=>{const s=await session(req.headers.cookie);return s?{user:{id:s.id,name:s.name}}:fail(reply,401,'Sign in again');});
web.post<{Body:Input}>('/api/session',async(req,reply)=>{
 const key=req.ip, now=Date.now();let a=attempts.get(key);
 if(a&&a.until>now&&a.n>=5)return fail(reply,429,'Too many attempts. Try again shortly.');
 const username=typeof req.body?.username==='string'?req.body.username.trim().toLowerCase().slice(0,64):'';
 const password=typeof req.body?.password==='string'?req.body.password.slice(0,256):'';
 const u=await query<Credential|null>("select row_to_json(a) from (select id,display_name as name,password_hash as hash from users where username="+arg(1)+")a",username);
 if(!await validPassword(password,u?.hash)||!u){if(!a||a.until<=now)a={n:0,until:now+30000};a.n++;if(a.n===5)a.until=now+30000;attempts.set(key,a);return fail(reply,401,'Invalid username or password');}
 attempts.delete(key);const t=opaque();await query("with x as (insert into sessions(token_hash,user_id,expires_at) values ("+arg(1)+","+arg(2)+"::uuid,clock_timestamp()+interval '8 hours') returning token_hash) select count(*)::int from x",digest(t),u.id);
 return reply.header('Set-Cookie',cookie(t)).send({user:{id:u.id,name:u.name}});
});
web.delete('/api/session',async(req,reply)=>{const s=await session(req.headers.cookie);if(s){await query("with x as (delete from sessions where token_hash="+arg(1)+" returning token_hash) select count(*)::int from x",s.sid);await disconnectSession(s.sid);}return reply.header('Set-Cookie',cookie('',0)).code(204).send();});
}
