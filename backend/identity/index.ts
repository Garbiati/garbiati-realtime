import type {FastifyInstance} from 'fastify';
import {query,arg} from '../../db.ts';
import {digest,opaque,hashPassword,validPassword,readCookie,cookie} from '../../auth.ts';
import {fail,type Input,type Person} from '../contracts.ts';

const avatars=new Set(['scout','smith','healer','scholar','warden','minstrel']);
export type Session=Person & {sid:string;expires:string};
type Credential=Person & {hash:string};
export async function session(header?:string){
 const token=readCookie(header);if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 return query<Session|null>("select row_to_json(a) from (select u.id,u.display_name as name,u.avatar_id as \"avatarId\",s.token_hash as sid,s.expires_at as expires from sessions s join users u on u.id=s.user_id where s.token_hash="+arg(1)+" and s.expires_at>clock_timestamp()) a",digest(token));
}

export function registerIdentity(web:FastifyInstance,disconnectSession:(id:string)=>Promise<void>,accountAdded:(account:Person)=>void,origin:string,profileUpdated:(account:Person)=>void) {
const secureCookie=new URL(origin).protocol==='https:';
const attempts=new Map<string,{n:number;until:number}>();
web.get('/api/session',async(req,reply)=>{const s=await session(req.headers.cookie);return s?{user:{id:s.id,name:s.name,avatarId:s.avatarId}}:fail(reply,401,'Sign in again');});
web.post<{Body:Input}>('/api/session',async(req,reply)=>{
 const key=req.ip, now=Date.now();let a=attempts.get(key);
 if(a&&a.until>now&&a.n>=5)return fail(reply,429,'Too many attempts. Try again shortly.');
 const username=typeof req.body?.username==='string'?req.body.username.trim().toLowerCase():'';
 const password=typeof req.body?.password==='string'?req.body.password:'';
 if(username.length>64||password.length>256)return fail(reply,401,'Invalid username or password');
 const u=await query<Credential|null>("select row_to_json(a) from (select id,display_name as name,password_hash as hash,avatar_id as \"avatarId\" from users where username="+arg(1)+")a",username);
 if(!await validPassword(password,u?.hash)||!u){if(!a||a.until<=now)a={n:0,until:now+30000};a.n++;if(a.n===5)a.until=now+30000;attempts.set(key,a);return fail(reply,401,'Invalid username or password');}
 attempts.delete(key);const t=opaque();await query("with x as (insert into sessions(token_hash,user_id,expires_at) values ("+arg(1)+","+arg(2)+"::uuid,clock_timestamp()+interval '8 hours') returning token_hash) select count(*)::int from x",digest(t),u.id);
 return reply.header('Set-Cookie',cookie(t,undefined,secureCookie)).send({user:{id:u.id,name:u.name,avatarId:u.avatarId}});
});
// The signup route is explicitly limited to the local demo.
const signupAttempts=new Map<string,{count:number;until:number}>();
web.post<{Body:Input}>('/api/accounts',async(req,reply)=>{
 if(!origin.match(/^http:\/\/localhost(?::[0-9]+)?$/))return fail(reply,404,'Not found');
 const display=typeof req.body?.username==='string'?req.body.username.trim():'';
 const password=req.body?.password;
 if(!display||display.length>64||display.toLowerCase().length>64||Array.from(display).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))return fail(reply,400,'Choose a valid username.');
 if(typeof password!=='string'||Array.from(password).length<6||password.length>256)return fail(reply,400,'Password must have at least 6 characters.');
 if(password!==req.body?.confirmPassword)return fail(reply,400,'Passwords do not match.');
 const now=Date.now(),previous=signupAttempts.get(req.ip);
 const a=previous&&previous.until>now?previous:{count:0,until:now+30000};
 if(a.count>=10)return fail(reply,429,'Too many attempts. Try again shortly.');
 a.count++;signupAttempts.set(req.ip,a);
 const token=opaque();
 const sql="with account as (insert into users(username,display_name,password_hash) values ("+arg(1)+","+arg(2)+","+arg(3)+") on conflict(username) do nothing returning id,display_name,avatar_id), login as (insert into sessions(token_hash,user_id,expires_at) select "+arg(4)+",id,clock_timestamp()+interval '8 hours' from account returning user_id) select row_to_json(x) from (select account.id,account.display_name as name,account.avatar_id as \"avatarId\" from account join login on login.user_id=account.id)x";
 const account=await query<Person|null>(sql,display.toLowerCase(),display,await hashPassword(password),digest(token));
 if(!account)return fail(reply,409,'That username is already taken.');
 accountAdded(account);
 return reply.header('Set-Cookie',cookie(token)).code(201).send({user:account});
});
web.patch<{Body:Input}>('/api/profile/avatar',async(req,reply)=>{
 const s=await session(req.headers.cookie);if(!s)return fail(reply,401,'Sign in again');
 const avatar=req.body?.avatarId;
 if(!req.body||Object.keys(req.body).length!==1||typeof avatar!=='string'||!avatars.has(avatar))return fail(reply,400,'Choose an avatar from the catalog');
 const account=await query<Person|null>("with a as (update users set avatar_id="+arg(1)+" where id="+arg(2)+"::uuid and exists (select 1 from sessions where token_hash="+arg(3)+" and user_id=users.id and expires_at>clock_timestamp()) returning id,display_name as name,avatar_id as \"avatarId\") select row_to_json(a) from a",avatar,s.id,s.sid);
 if(!account)return fail(reply,401,'Sign in again');
 profileUpdated(account);return {user:account};
});
web.delete('/api/session',async(req,reply)=>{const s=await session(req.headers.cookie);if(s){await query("with x as (delete from sessions where token_hash="+arg(1)+" returning token_hash) select count(*)::int from x",s.sid);await disconnectSession(s.sid);}return reply.header('Set-Cookie',cookie('',0,secureCookie)).code(204).send();});
}
