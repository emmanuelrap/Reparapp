import test from 'node:test';import assert from 'node:assert/strict';
import {Subscriptions,SubscriptionJournal} from './subscriptions';
import {normalizeCheckout,decodeSubscription,decodeCheckout,decodeSubscriptionCatalog,subscriptionErrorMessage,SubscriptionError,type CheckoutRequest} from '../domain/subscriptions';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',account='00000000-0000-4000-8000-000000000002',op='00000000-0000-4000-8000-000000000020';
const scope={actorId:actor,businessId:biz};
test('session change after a simulated subscription attempt requests reconciliation',()=>{
 const message=subscriptionErrorMessage(new SubscriptionError('SESSION_CHANGED'));assert.match(message,/sesión cambió/i);assert.match(message,/conserva el intento/i);
});
const request:CheckoutRequest={business_id:biz,action:'checkout',operation_key:op,plan_code:'business',months:3,expected_version:0,price_version:1,quoted_amount_cents:159900,acknowledge_simulation:true};
const catalog={price_version:1,currency:'MXN',provisional:true,plans:['personal','business'].map(code=>({code,periods:[1,3,12].map(months=>({months,amount_cents:code==='personal'?months===1?29900:months===3?79900:299900:months===1?59900:months===3?159900:599900}))}))};
const receipt={business_id:biz,account_id:account,operation_key:op,plan_code:'business',months:3,version:1,period_start:'2026-10-07T12:00:00Z',period_end:'2027-01-07T12:00:00Z',payment_status:'simulated',charged:false,price_version:1,amount_cents:159900,currency:'MXN'};
const result={ok:true,replayed:false,receipt};
const snapshot={business_id:biz,account_id:null,simulation_enabled:true,server_now:'2026-10-07T12:00:00Z',subscription:null,catalog};
test('checkout only accepts self-service plans and explicit simulation acknowledgment',()=>{
 assert.deepEqual(normalizeCheckout(request),request);
 for(const change of [{plan_code:'free'},{plan_code:'enterprise'},{months:0},{months:'3'},{acknowledge_simulation:false},{paid:true},{expected_version:-1},{quoted_amount_cents:0}])assert.throws(()=>normalizeCheckout({...request,...change}),SubscriptionError);
});
test('catalog decodes exact periods and rejects repeated/missing plans or false currency',()=>{
 assert.equal(decodeSubscriptionCatalog(catalog).plans[0].periods[2].amount_cents,299900);
 assert.throws(()=>decodeSubscriptionCatalog({...catalog,currency:'USD'}));
 assert.throws(()=>decodeSubscriptionCatalog({...catalog,plans:[catalog.plans[0],catalog.plans[0]]}));
 assert.throws(()=>decodeSubscriptionCatalog({...catalog,plans:[{...catalog.plans[0],periods:[catalog.plans[0].periods[0],catalog.plans[0].periods[0],catalog.plans[0].periods[2]]},catalog.plans[1]]}));
});
test('snapshot is bound to the selected business and valid account/period',()=>{
 assert.equal(decodeSubscription(snapshot,biz).subscription,null);
 assert.throws(()=>decodeSubscription(snapshot,account));
 assert.throws(()=>decodeSubscription({...snapshot,subscription:{account_id:account,plan_code:'business'}},biz));
});
test('receipt binds key, scope, plan, period, version, amount; simulation never proves money collected',()=>{
 assert.deepEqual(decodeCheckout(result,request),receipt);
 for(const change of [{charged:true},{payment_status:'approved'},{business_id:account},{operation_key:account},{months:12},{version:2},{amount_cents:1},{price_version:2},{period_end:receipt.period_start}])assert.throws(()=>decodeCheckout({...result,receipt:{...receipt,...change}},request));
});
test('actor mismatch stops dispatch; remote access errors stay access errors',async()=>{
 let calls=0;const port:WorkshopReadPort={read:async()=>({data:[],error:null}),rpc:async()=>{calls++;return {data:null,error:{code:'P0001',message:'ACCESS_DENIED'}};}};
 await assert.rejects(new Subscriptions(port,async()=>account).checkout(scope,request),/ACCESS_DENIED/);assert.equal(calls,0);
 await assert.rejects(new Subscriptions(port,async()=>actor).checkout(scope,request),/ACCESS_DENIED/);assert.equal(calls,1);
});
test('lost response leaves same journal intent; retry confirms same receipt and conditional cleanup',async()=>{
 const map=new Map<string,string>();const storage={getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};
 const journal=new SubscriptionJournal(storage);let calls=0;
 const service=new Subscriptions({read:async()=>({data:[],error:null}),rpc:async(_n,r)=>{calls++;assert.deepEqual(r,request);if(calls===1)throw Error('response lost');return {data:{...result,replayed:true},error:null};}},async()=>actor);
 await journal.begin(scope,request);await assert.rejects(service.checkout(scope,request));
 assert.deepEqual(await new SubscriptionJournal(storage).read(scope),request);
 assert.equal(await journal.read({...scope,actorId:account}),null);
 await assert.rejects(journal.begin(scope,{...request,operation_key:account}),/STORAGE_ERROR/);
 assert.deepEqual(await service.checkout(scope,(await journal.read(scope))!),receipt);
 assert.equal(await journal.clear(scope,account),false);assert.deepEqual(await journal.read(scope),request);
 assert.equal(await journal.clear(scope,op),true);assert.equal(await journal.read(scope),null);
});
test('storage failures and corrupt intent are not interpreted as empty checkout',async()=>{
 const storage={getItem:async()=>'{bad',setItem:async()=>{throw Error();},removeItem:async()=>{throw Error();}};
 const journal=new SubscriptionJournal(storage);await assert.rejects(journal.read(scope),/STORAGE_ERROR/);await assert.rejects(journal.begin(scope,request),/STORAGE_ERROR/);
});
test('read forwards cancellation and decodes authoritative server prices',async()=>{
 const c=new AbortController();const service=new Subscriptions({read:async()=>({data:[],error:null}),rpc:async(name,r,signal)=>{assert.equal(name,'subscription_checkout');assert.deepEqual(r,{business_id:biz,action:'read'});assert.equal(signal,c.signal);return {data:snapshot,error:null};}},async()=>actor);
 assert.equal((await service.read(scope,c.signal)).catalog.plans[1].periods[0].amount_cents,59900);
});
test('changed authentication during dispatch never adopts a receipt',async()=>{
 let checks=0;const service=new Subscriptions({read:async()=>({data:[],error:null}),rpc:async()=>({data:result,error:null})},async()=>++checks===1?actor:account);
 await assert.rejects(service.checkout(scope,request),/SESSION_CHANGED/);
});
