import {isProductionChatOrigin,validIssuerUsername} from './backend/identity/production.ts';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {query,psql,arg} from './db.ts';
import {hashPassword,opaque,validPassword} from './auth.ts';
const hostedAccountsFile=process.env.HOSTED_DEMO_ACCOUNTS_FILE;
const localSeed=process.env.SEED_TEST_ACCOUNTS==='1';
const productionPasswordFile=process.env.FIRELINK_PROD_BOOTSTRAP_PASSWORD_FILE;
const productionOrigin=isProductionChatOrigin(new URL(process.env.APP_ORIGIN??'http://localhost'));
if(Number(Boolean(hostedAccountsFile))+Number(localSeed)+Number(Boolean(productionPasswordFile))>1)throw new Error('Choose one account setup mode.');
if((productionOrigin||process.env.FARILINK_RELEASE_CHANNEL==='Production')&&(localSeed||hostedAccountsFile))throw new Error('Demo accounts are not allowed in production.');
if(productionPasswordFile&&(!productionOrigin||process.env.FARILINK_RELEASE_CHANNEL!=='Production'))throw new Error('Owner bootstrap is restricted to the production HTTPS origin.');
if(hostedAccountsFile&&new URL(process.env.APP_ORIGIN??'http://localhost').protocol!=='https:')throw new Error('Hosted account setup requires HTTPS.');
await psql(await readFile(new URL('sql/001_chat.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=2')!==1)await psql(await readFile(new URL('sql/002_attachments.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=3')!==1)await psql(await readFile(new URL('sql/003_avatars.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=4')!==1)await psql(await readFile(new URL('sql/004_invitations.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=5')!==1)await psql(await readFile(new URL('sql/005_read_receipts.sql',import.meta.url),'utf8'));
if(localSeed)await seedTestAccounts();
if(hostedAccountsFile)await seedHostedAccounts(hostedAccountsFile);
if(productionPasswordFile)await bootstrapProductionOwner(productionPasswordFile);
console.log('Database is ready');

async function bootstrapProductionOwner(path:string){
 const productionIssuer=process.env.FARILINK_INVITE_ISSUER??'';
 if(!validIssuerUsername(productionIssuer))throw new Error('Choose a valid username for the production owner.');
 const displayName=process.env.FIRELINK_PROD_OWNER_DISPLAY_NAME??productionIssuer;
 if(!displayName.trim()||displayName.length>64||/[\u0000-\u001f\u007f]/u.test(displayName))throw new Error('Invalid display name.');
 const password=(await readFile(path,'utf8')).trimEnd();
 if(!/^[-_a-zA-Z0-9]{24,128}$/.test(password))throw new Error('Invalid production bootstrap credential.');
 const current=await query<{passwordHash:string}|null>('select row_to_json(x) from (select password_hash as "passwordHash" from users where username='+arg(1)+') x',productionIssuer);
 if(current){
  if(!await validPassword(password,current.passwordHash))throw new Error('Owner already exists with another credential; nothing was changed.');
  return;
 }
 const inserted=await query<number>('with saved as (insert into users(username,display_name,password_hash) select '+arg(1)+', '+arg(2)+', '+arg(3)+' where not exists (select 1 from users) on conflict (username) do nothing returning id) select count(*)::int from saved',productionIssuer,displayName,await hashPassword(password));
 if(inserted!==1)throw new Error('Owner bootstrap requires an empty database. No existing account was changed.');
}

async function seedTestAccounts(){
const local=resolve(process.env.DEMO_CREDENTIALS||'.local/demo-accounts.json');
await mkdir(dirname(local),{recursive:true,mode:0o700});
const seeded=['Alessandro','Bruno','Cristiano'];

let creds:Record<string,unknown>|undefined;
try{creds=JSON.parse(await readFile(local,'utf8'));}catch(e){if(!(e instanceof Error && 'code' in e && e.code==='ENOENT'))throw e;}
const entries=await query<string[]>("select coalesce(json_agg(username),'[]') from users");
if(!creds){
 if(seeded.some(name=>entries.includes(name.toLowerCase())))throw new Error('Existing accounts were not changed. Restore the local credentials file or use an explicitly clean test environment.');
 creds=Object.fromEntries(seeded.map(x=>[x.toLowerCase(),opaque().slice(0,24)]));
 await writeFile(local,JSON.stringify(creds,null,2)+'\n',{mode:0o600,flag:'wx'});
}
for(const display of seeded){const username=display.toLowerCase();if(entries.includes(username))continue;
 const password=creds[username];
 if(typeof password!=='string')throw new Error('Local credential file is missing a fixture account.');
 const hash=await hashPassword(password);
 await query("with saved as (insert into users(username,display_name,password_hash) values ("+arg(1)+","+arg(2)+","+arg(3)+") on conflict(username) do nothing returning id) select count(*)::int from saved",username,display,hash);
}
}


async function seedHostedAccounts(path:string){
 let input:unknown;
 try{input=JSON.parse(await readFile(path,'utf8'));}catch{throw new Error('Could not load the hosted demo account secret.');}
 if(!Array.isArray(input)||input.length<2||input.length>3)throw new Error('Supply two or three hosted demo accounts.');
 const names=new Set<string>();
 const accounts:{username:string;display_name:string;password_hash:string;password:string}[]=[];
 for(const entry of input){
  const {username,displayName,password}=entry??{};
  if(typeof username!=='string'||!/^[a-z][a-z0-9_-]{1,31}$/.test(username)||names.has(username)||
    typeof displayName!=='string'||!displayName.trim()||displayName.length>64||/[\u0000-\u001f\u007f]/u.test(displayName)||
    typeof password!=='string'||!/^[-_a-zA-Z0-9]{24,128}$/.test(password)){
   throw new Error('Invalid hosted demo account configuration.');
  }
  names.add(username);
  accounts.push({username,display_name:displayName,password_hash:await hashPassword(password),password});
 }
 const provisioned=await query<{username:string;password_hash:string}[]>(
  "with input as (select * from jsonb_to_recordset("+arg(1)+"::jsonb) as i(username text,display_name text,password_hash text)), saved as (insert into users(username,display_name,password_hash) select username,display_name,password_hash from input on conflict(username) do nothing returning username,password_hash) select coalesce(json_agg(row_to_json(a)),'[]') from (select * from saved union all select u.username,u.password_hash from users u join input i using(username)) a",
  JSON.stringify(accounts.map(({username,display_name,password_hash})=>({username,display_name,password_hash})))
 );
 for(const account of accounts){
  if(!await validPassword(account.password,provisioned.find(x=>x.username===account.username)?.password_hash))throw new Error('A hosted demo account already exists with different credentials; nothing was overwritten.');
 }
}
