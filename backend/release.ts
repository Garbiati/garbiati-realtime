const versionPattern=/^(?:[0-9]{1,4}\.){2}[1-9][0-9]{0,11}\.[1-9][0-9]{0,5}$/;
export function releaseBadge(version:string|undefined,channel:string|undefined,origin:string):string{
 if(version&&/^[0-9]{1,4}(?:[.][0-9]{1,4}){2}$/.test(version)&&channel==='Production')return version+' · '+channel;
 if(version&&versionPattern.test(version)&&(channel==='HML'||channel==='Production'))return version+' · '+channel;
 const host=new URL(origin);
 return host.protocol==='http:'&&host.hostname==='localhost'?'Local build':'';
}
