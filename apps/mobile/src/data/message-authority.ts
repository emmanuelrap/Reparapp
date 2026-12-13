import {ItemError} from '../domain/job-items';

// The lease must outlive preparation and the synchronous user gesture. It is
// released explicitly, or automatically by the browser when its context closes.
export type MessageAuthorityLease={release():void};
export type MessageAuthorityLocks={request(name:string,options:{ifAvailable:true},callback:(lock:unknown|null)=>Promise<void>):Promise<unknown>};

export async function acquireMessageAuthority(locks:MessageAuthorityLocks,name:string):Promise<MessageAuthorityLease>{
 let decide!:(lease:MessageAuthorityLease|null)=>void;
 let reject!:(reason:unknown)=>void;
 const acquired=new Promise<MessageAuthorityLease|null>((resolve,fail)=>{decide=resolve;reject=fail;});
 try{
  void locks.request(name,{ifAvailable:true},async lock=>{
   if(!lock){decide(null);return;}
   let release!:()=>void;
   const held=new Promise<void>(resolve=>{release=resolve;});
   decide({release});
   await held;
  }).catch(()=>reject(new ItemError('AUTHORITY_FAILED')));
 }catch{reject(new ItemError('AUTHORITY_FAILED'));}
 const lease=await acquired;
 if(!lease)throw new ItemError('OPERATION_PENDING');
 return lease;
}
