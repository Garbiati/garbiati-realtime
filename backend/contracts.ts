import type {FastifyReply} from 'fastify';
export const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const fail=(reply:FastifyReply,status:number,error:string)=>reply.code(status).send({error});
export type {Account as Person,StoredMessage as Message} from '../shared/chat-contract.ts';
export type Input=Record<string,unknown>;
export const payload=(value:unknown):Input=>value!==null&&typeof value==='object'?value as Input:{};
