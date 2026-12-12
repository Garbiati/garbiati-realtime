import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {query,psql,arg} from './db.ts';
import {hashPassword,opaque} from './auth.ts';
await psql(await readFile(new URL('sql/001_chat.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=2')!==1)await psql(await readFile(new URL('sql/002_attachments.sql',import.meta.url),'utf8'));
if(await query('select count(*)::int from schema_migrations where version=3')!==1)await psql(await readFile(new URL('sql/003_avatars.sql',import.meta.url),'utf8'));
if(process.env.SEED_TEST_ACCOUNTS==='1')await seedTestAccounts();
console.log('Database is ready');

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
