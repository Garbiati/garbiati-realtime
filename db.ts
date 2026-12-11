import {spawn} from 'node:child_process';
export async function psql(source:string){
 return new Promise<string>((resolve,reject)=>{
  const child=spawn(process.env.PSQL_BIN||'psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{env:{...process.env,PGCONNECT_TIMEOUT:'4',PGOPTIONS:'-c statement_timeout=8000 -c timezone=UTC'},stdio:['pipe','pipe','pipe']});
  let stdout='';
  const timer=setTimeout(()=>child.kill(),12000);timer.unref();
  child.stdout.on('data',d=>stdout+=d);
  child.stderr.resume();
  child.stdin.on('error',()=>{});
  child.on('error',()=>{clearTimeout(timer);reject(new Error('Database unavailable'));});
  child.on('close',code=>{clearTimeout(timer);code===0?resolve(stdout.trim()):reject(new Error('Database query failed'));});
  child.stdin.end(source);
 });
}
// Only server-owned query strings are accepted. Values use PostgreSQL extended
// query protocol via psql 17 \bind. Hex limits the CLI's lexical surface; it
// is decoded as a bound value on the server, never concatenated into SQL.
export const arg=(i:number)=>"convert_from(decode($"+i+"::text,'hex'),'UTF8')";
export async function query<T>(sql:string,...values:string[]):Promise<T>{
 if(/[\\;]/.test(sql))throw new Error('Only one static SQL statement is allowed');
 const encoded=values.map(v=>"'"+Buffer.from(String(v),'utf8').toString('hex')+"'").join(' ');
 const stmt=values.length?sql+'\n\\bind '+encoded+'\n\\g\n':sql+';\n';
 const out=await psql(stmt);
 return (out?JSON.parse(out):null) as T;
}
