import {itemUuid} from '../domain/job-items';
import {decodeCheckout,decodeSubscription,normalizeCheckout,SubscriptionError,type CheckoutRequest,type SubscriptionScope} from '../domain/subscriptions';
import {SerialQueue,type KeyValueStorage} from './storage';
import type {WorkshopReadPort} from './workshop-read';

export class Subscriptions {
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(s:SubscriptionScope,r:Record<string,unknown>,signal?:AbortSignal){
  if(!itemUuid(s.actorId)||!itemUuid(s.businessId)||await this.actor()!==s.actorId)throw new SubscriptionError('ACCESS_DENIED');
  if(signal?.aborted)throw new SubscriptionError('REMOTE_ERROR');
  if(!this.port.rpc)throw new SubscriptionError('SETUP_REQUIRED');
  const result=await this.port.rpc('subscription_checkout',r,signal);
  if(signal?.aborted)throw new SubscriptionError('REMOTE_ERROR');
  if(await this.actor()!==s.actorId)throw new SubscriptionError('SESSION_CHANGED');
  if(signal?.aborted)throw new SubscriptionError('REMOTE_ERROR');
  if(result.error){const e=result.error;throw new SubscriptionError(e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='42501'?'ACCESS_DENIED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return result.data;
 }
 async read(s:SubscriptionScope,signal?:AbortSignal){return decodeSubscription(await this.call(s,{action:'read',business_id:s.businessId},signal),s.businessId);}
 async checkout(s:SubscriptionScope,input:CheckoutRequest){
  const r=normalizeCheckout(input);if(r.business_id!==s.businessId)throw new SubscriptionError('ACCESS_DENIED');
  // TODO(subscription-provider): use a server-created priced checkout and wait for
  // verified provider approval. Never approve payment based on a browser redirect.
  return decodeCheckout(await this.call(s,r),r);
 }
}
// Shared within this JS runtime; not a lock across independent processes.
const subscriptionJournalQueue=new SerialQueue();
export class SubscriptionJournal {
 private queue=subscriptionJournalQueue;constructor(private storage:KeyValueStorage){}
 private key(s:SubscriptionScope){if(!itemUuid(s.actorId)||!itemUuid(s.businessId))throw new SubscriptionError('STORAGE_ERROR');return `subscription-checkout-v1:${s.actorId}:${s.businessId}`;}
 private async readUnsafe(s:SubscriptionScope){const raw=await this.storage.getItem(this.key(s));if(raw===null)return null;const r=normalizeCheckout(JSON.parse(raw));if(r.business_id!==s.businessId)throw Error();return r;}
 read(s:SubscriptionScope){return this.queue.run(async()=>{try{return await this.readUnsafe(s);}catch{throw new SubscriptionError('STORAGE_ERROR');}});}
 begin(s:SubscriptionScope,input:CheckoutRequest){return this.queue.run(async()=>{try{const r=normalizeCheckout(input);if(r.business_id!==s.businessId)throw Error();const current=await this.readUnsafe(s);if(current){if(JSON.stringify(current)!==JSON.stringify(r))throw Error();return current;}await this.storage.setItem(this.key(s),JSON.stringify(r));return r;}catch{throw new SubscriptionError('STORAGE_ERROR');}});}
 clear(s:SubscriptionScope,operationKey:string){return this.queue.run(async()=>{try{const current=await this.readUnsafe(s);if(!current||current.operation_key!==operationKey)return false;await this.storage.removeItem(this.key(s));return true;}catch{throw new SubscriptionError('STORAGE_ERROR');}});}
}
