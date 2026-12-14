export function validIssuerUsername(username:string):boolean{
 return /^[a-z][a-z0-9_-]{1,31}$/.test(username);
}
export function isProductionChatOrigin(origin:URL):boolean{
 return origin.protocol==='https:'&&!origin.port&&!origin.username&&!origin.password&&
  origin.pathname==='/'&&!origin.search&&!origin.hash&&
  /^garbiati-chat-prod-[0-9]+[.]us-central1[.]run[.]app$/.test(origin.hostname);
}
