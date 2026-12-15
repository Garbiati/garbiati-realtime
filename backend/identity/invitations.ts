import {arg,query} from '../../db.ts';
import type {Person} from '../contracts.ts';

export const isInviteToken=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);

export function createAttemptLimit(limit:number,windowMs:number,maxKeys=256){
 const keys=new Map<string,{count:number;until:number}>();
 return (key:string)=>{
  const now=Date.now();
  let item=keys.get(key);
  if(!item||item.until<=now){
   if(keys.size>=maxKeys)for(const [k,v] of keys)if(v.until<=now)keys.delete(k);
   if(!keys.has(key)&&keys.size>=maxKeys)return false;
   item={count:0,until:now+windowMs};keys.set(key,item);
  }
  if(item.count>=limit)return false;
  item.count++;return true;
 };
}

export function issueInvite(hash:string,issuerId:string,sessionHash:string){
 // One atomic daily bucket prevents parallel requests from exceeding the quota.
 return query<{expiresAt:string}|null>(
  "with permitted as (select user_id from sessions where token_hash="+arg(3)+" and user_id="+arg(2)+"::uuid and expires_at>clock_timestamp()), quota as (insert into invite_issue_daily(issuer_id,day,issued) select user_id,(now() at time zone 'UTC')::date,1 from permitted on conflict(issuer_id,day) do update set issued=invite_issue_daily.issued+1 where invite_issue_daily.issued<5 returning issuer_id), issued as (insert into registration_invites(token_hash,issuer_id,expires_at) select "+arg(1)+",issuer_id,clock_timestamp()+interval '24 hours' from quota returning expires_at as \"expiresAt\") select row_to_json(issued) from issued",
  hash,issuerId,sessionHash);
}

export function redeemInvite(hash:string,username:string,display:string,passwordHash:string,sessionHash:string){
 // Lock the invite before attempting insertion. A name conflict does not consume it.
 return query<{result:'created';account:Person}|{result:'unavailable'|'conflict';account:null}>(
  "with candidate as materialized (select token_hash from registration_invites where token_hash="+arg(1)+" and redeemed_at is null and expires_at>clock_timestamp() for update), account as (insert into users(username,display_name,password_hash) select "+arg(2)+","+arg(3)+","+arg(4)+" from candidate on conflict(username) do nothing returning id,display_name as name,avatar_id as \"avatarId\"), spent as (update registration_invites i set redeemed_at=clock_timestamp() from candidate c,account a where i.token_hash=c.token_hash returning a.id), login as (insert into sessions(token_hash,user_id,expires_at) select "+arg(5)+",id,clock_timestamp()+interval '8 hours' from spent returning user_id) select json_build_object('result',case when exists(select 1 from login) then 'created' when exists(select 1 from candidate) then 'conflict' else 'unavailable' end,'account',(select row_to_json(a) from account a join login l on a.id=l.user_id))",
  hash,username,display,passwordHash,sessionHash);
}
