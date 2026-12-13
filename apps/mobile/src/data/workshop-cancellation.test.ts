import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeed} from './seed';
import {WorkshopReader,type WorkshopReadPort} from './workshop-read';

const seed=createSeed(), member=seed.business_members.find(m=>m.role==='owner'&&m.is_active)!;
const actor=member.user_id,business=member.business_id;
const job=seed.jobs.find(j=>j.business_id===business)!;
const authorized=(table:string)=>table==='profiles'?[{id:actor,name:'Prueba',username:null}]:
 [{...member,business:seed.businesses.find(b=>b.id===business)}];

test('cancelled access never starts a protected read',async()=>{
 let reads=0;const controller=new AbortController();controller.abort();
 const port={read:async()=>{reads++;return {data:[],error:null};}} as WorkshopReadPort;
 await assert.rejects(new WorkshopReader(port).access(actor,controller.signal),{code:'UNAVAILABLE'});
 assert.equal(reads,0);
});
test('cancellation while reading profile stops membership lookup',async()=>{
 let reads=0,release!:()=>void,started!:()=>void;const controller=new AbortController();
 const waiting=new Promise<void>(resolve=>{started=resolve;});
 const port={read:async(table:string)=>{reads++;started();await new Promise<void>(resolve=>{release=resolve;});return {data:authorized(table),error:null};}} as WorkshopReadPort;
 const pending=new WorkshopReader(port).access(actor,controller.signal);await waiting;controller.abort();release();
 await assert.rejects(pending,{code:'UNAVAILABLE'});assert.equal(reads,1);
});
for(const operation of ['search','home','payments'] as const)test(`${operation} discards response if cancelled after dispatch`,async()=>{
 let release!:()=>void,started!:()=>void,calls=0;const controller=new AbortController();
 const waiting=new Promise<void>(resolve=>{started=resolve;});
 const port:WorkshopReadPort={read:async table=>({data:authorized(table),error:null}),rpc:async()=>{
  calls++;started();await new Promise<void>(resolve=>{release=resolve;});return {data:null,error:null};
 }};
 const reader=new WorkshopReader(port);
 const pending=operation==='search'?reader.searchJobs(actor,business,'',null,controller.signal):
  operation==='home'?reader.home(actor,business,null,controller.signal):reader.payments(actor,business,job.id,controller.signal);
 await waiting;controller.abort();release();await assert.rejects(pending,{code:'UNAVAILABLE'});assert.equal(calls,1);
});
