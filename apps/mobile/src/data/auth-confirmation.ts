import {itemUuid} from '../domain/job-items';
export type ConfirmationLink={kind:'verify';token:string}|{kind:'expired'|'invalid'|'recovery'};
export type ConfirmationStatus='success'|'expired'|'invalid'|'unavailable'|'recovery';
export interface ConfirmationPort{getUser(token:string):Promise<{data:{user:{id:string;email_confirmed_at?:string}|null};error:{status?:number}|null}>;}
const sensitive=['access_token','refresh_token','token_type','expires_in','expires_at','type','error','error_code','error_description'];
export function readConfirmationLink(href:string):{link:ConfirmationLink|null;cleanUrl:string}{
 const url=new URL(href),fragment=new URLSearchParams(url.hash.slice(1));
 const source=fragment.has('access_token')||fragment.has('error')||fragment.has('error_code')||fragment.has('error_description')||fragment.has('refresh_token')?fragment:url.searchParams;
 const present=['access_token','refresh_token','error','error_code','error_description'].some(k=>source.has(k));
 if(!present)return {link:null,cleanUrl:url.href};
 let link:ConfirmationLink;
 if(source.has('error')||source.has('error_code')||source.has('error_description'))link={kind:source.get('error_code')==='otp_expired'?'expired':'invalid'};
 else if(source.get('type')==='recovery')link={kind:'recovery'};
 else if(!['signup','email'].includes(source.get('type')??'')||!source.get('access_token')||source.getAll('access_token').length!==1||source.getAll('type').length!==1)link={kind:'invalid'};
 else link={kind:'verify',token:source.get('access_token')!};
 for(const key of sensitive){fragment.delete(key);url.searchParams.delete(key);}
 url.hash=fragment.toString();return {link,cleanUrl:url.href};
}
// Validate against Auth, not decoded claims or URL flags. Never import the link session into storage.
export async function verifyConfirmation(port:ConfirmationPort,link:ConfirmationLink,timeoutMs=15000):Promise<ConfirmationStatus>{
 if(link.kind!=='verify')return link.kind;
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const {data,error}=await Promise.race([port.getUser(link.token),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeoutMs);})]);
  if(error)return error.status===401||error.status===403?'expired':'unavailable';
  return data.user&&itemUuid(data.user.id)&&typeof data.user.email_confirmed_at==='string'&&Number.isFinite(Date.parse(data.user.email_confirmed_at))?'success':'invalid';
 }catch{return 'unavailable';}finally{if(timer)clearTimeout(timer);}
}
