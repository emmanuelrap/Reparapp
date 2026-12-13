import {MediaError,type MediaScope} from '../domain/job-media';

// Runtime-local protection only: independent processes require a platform lock.
const active=new Map<string,number>();
const key=(scope:MediaScope,id:string)=>JSON.stringify([scope.actorId,scope.businessId,scope.jobId,id]);
export function acquireNativeMediaLease(scope:MediaScope,id:string){
 const name=key(scope,id);active.set(name,(active.get(name)??0)+1);let released=false;
 return ()=>{if(released)return;released=true;const count=active.get(name)??0;if(count<=1)active.delete(name);else active.set(name,count-1);};
}
export function requireNativeMediaIdle(scope:MediaScope,id:string){if(active.has(key(scope,id)))throw new MediaError('STORAGE');}
