import {normalizeAttention,type AttentionRequest,type AttentionScope,AttentionJournal,AttentionService} from './attention';
import {ItemError} from '../domain/job-items';

// Resolve only after the receipt and local cleanup; callers must not announce success earlier.
export async function commitAttentionChange(scope:AttentionScope,input:AttentionRequest,journal:AttentionJournal,service:AttentionService,options:{prepare?:()=>Promise<void>;onPending:(request:AttentionRequest)=>void;confirmed?:()=>Promise<void>}){
 const request=normalizeAttention(input);
 await options.prepare?.();
 try{await journal.save(scope,request);}catch(preparationError){
  let recovered:AttentionRequest|null=null;try{recovered=await journal.read(scope);}catch{}
  options.onPending(recovered??request);throw preparationError;
 }
 options.onPending(request);
 await service.write(scope,request);
 try{await options.confirmed?.();await journal.clear(scope,request.operation_key);}catch{throw new ItemError('CONFIRMED_LOCAL_ERROR');}
}
