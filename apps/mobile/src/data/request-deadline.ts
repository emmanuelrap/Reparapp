import {WorkshopReadError} from './workshop-read';

// A stalled transport may ignore abort; the caller must still regain control.
export async function withRequestDeadline<T>(run:(signal:AbortSignal)=>PromiseLike<T>,signal?:AbortSignal,timeoutMs=30000):Promise<T>{
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 let rejectAbort:(reason:unknown)=>void=()=>{};
 const interrupted=new Promise<never>((_,reject)=>{rejectAbort=reject;});
 const abort=()=>{controller.abort();rejectAbort(new WorkshopReadError('UNAVAILABLE'));};
 try{
  if(signal?.aborted)throw new WorkshopReadError('UNAVAILABLE');
  signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(abort,timeoutMs);
  return await Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw new WorkshopReadError('UNAVAILABLE');return run(controller.signal);}),interrupted]);
 }finally{if(timer!==undefined)clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
