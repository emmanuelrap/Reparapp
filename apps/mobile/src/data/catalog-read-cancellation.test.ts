import test from 'node:test';
import assert from 'node:assert/strict';
import {ServiceCatalog,type CatalogPort} from './service-catalog';
import {SupplyCatalog,type SupplyPort} from './supply-catalog';

const actorId='00000000-0000-4000-8000-000000000011';
const businessId='00000000-0000-4000-8000-000000000001';
const scope={actorId,businessId};
for(const kind of ['services','supplies'] as const){
 const make=(port:CatalogPort|SupplyPort)=>kind==='services'?new ServiceCatalog(port as CatalogPort):new SupplyCatalog(port as SupplyPort);
 test(`${kind}: an already cancelled read does not dispatch`,async()=>{
  let calls=0;const controller=new AbortController();controller.abort();
  const port={actor:async()=>actorId,read:async()=>{calls++;return {data:null,error:null};},write:async()=>({data:null,error:null})};
  await assert.rejects(make(port).read(scope,controller.signal),{code:'UNAVAILABLE'});assert.equal(calls,0);
 });
 for(const phase of ['transport','identity'] as const)test(`${kind}: cancellation during ${phase} rejects late data`,async()=>{
  let reads=0,checks=0,release!:()=>void,started!:()=>void;const controller=new AbortController();
  const waiting=new Promise<void>(resolve=>{started=resolve;});
  const pause=async()=>{started();await new Promise<void>(resolve=>{release=resolve;});};
  const port={actor:async()=>{if(++checks===2&&phase==='identity')await pause();return actorId;},
   read:async()=>{reads++;if(phase==='transport')await pause();return {data:{business_id:businessId,role:'owner',items:[]},error:null};},
   write:async()=>({data:null,error:null})};
  const pending=make(port).read(scope,controller.signal);await waiting;controller.abort();release();
  await assert.rejects(pending,{code:'UNAVAILABLE'});assert.equal(reads,1);
 });
}
