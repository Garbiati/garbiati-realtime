import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
const work=(password:string,salt:string,length:number)=>new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,length,(err,key)=>err?reject(err):resolve(key)));
export const digest=(t:string)=>createHash('sha256').update(t).digest('hex');
export const opaque=()=>randomBytes(32).toString('base64url');
export async function hashPassword(password:string){
 const salt=randomBytes(16).toString('hex');const key=await work(password,salt,32);
 return salt+':'+key.toString('hex');
}
export async function validPassword(password:string,stored?:string){
 const [salt,key]=(stored||'00000000000000000000000000000000:'+'00'.repeat(32)).split(':');
 const actual=await work(password,salt,32);const expected=Buffer.from(key??'','hex');
 return expected.length===actual.length&&timingSafeEqual(actual,expected)&&!!stored;
}
export function readCookie(s=''){return s.split(';').map(x=>x.trim()).find(x=>x.startsWith('garbiati_session='))?.slice(17)||'';}
export const cookie=(value:string,age=28800,secure=false)=>'garbiati_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
