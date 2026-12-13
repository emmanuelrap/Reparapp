import test from 'node:test';
import assert from 'node:assert/strict';
import {MessageHistoryService} from './message-history';
import {decodeMessagePage,normalizePreparation,type MessagePreparation} from '../domain/message-history';
import type {WorkshopReadPort} from './workshop-read';
const a='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003';
const scope={actorId:a,businessId:biz,jobId:job},at='2026-10-06T12:00:00.123456+00:00';
const request:MessagePreparation={business_id:biz,job_id:job,operation_key:id,channel:'whatsapp',phone:'523111234567',content_text:'  Hola 🙂\n',artifact:null};
const entry={id,business_id:biz,job_id:job,actor_user_id:a,created_at:at,channel:'whatsapp',phone:request.phone,content_text:request.content_text,artifact:null,outcome:'prepared',outcome_at:null};
test('message history preserves exact content and rejects undeclared delivery states/private artifact fields',()=>{
 assert.equal(normalizePreparation(request).content_text,request.content_text);
 for(const patch of [{content_text:''},{channel:'sent'},{phone:4},{content_text:'🙂'.repeat(400001)},{artifact:{object_path:'private'}}])assert.throws(()=>normalizePreparation({...request,...patch} as MessagePreparation));
 const {content_text,...summary}=entry;assert.equal(decodeMessagePage({items:[summary],next_cursor:null},biz,job).items.length,1);
 for(const patch of [{outcome:'delivered'},{outcome_at:at},{business_id:job},{content_text:'not a compact entry'}])assert.throws(()=>decodeMessagePage({items:[{...summary,...patch}],next_cursor:null},biz,job));
 assert.throws(()=>decodeMessagePage({items:[summary,summary],next_cursor:null},biz,job));
});
test('service binds actor/scope, accepts replay without another external effect and validates snapshots by fields',async()=>{
 let actor:string|null=a,calls=0;
 const port={rpc:async()=>{calls++;return {data:{ok:true,replayed:true,data:entry},error:null};}} as unknown as WorkshopReadPort;
 const service=new MessageHistoryService(port,async()=>actor);
 assert.equal((await service.prepare(scope,request)).content_text,request.content_text);assert.equal(calls,1);
 actor=null;await assert.rejects(service.prepare(scope,request));assert.equal(calls,1);
 actor=a;await assert.rejects(service.prepare(scope,{...request,business_id:job}));assert.equal(calls,1);
 const artifact={name:'resumen.png',mime:'image/png',media_id:null,page:0,total_pages:1,content_text:'Página'};
 const reversed=Object.fromEntries(Object.entries(artifact).reverse());
 const fileRequest={...request,channel:'file' as const,phone:'',artifact};
 const filePort={rpc:async()=>({data:{ok:true,replayed:false,data:{...entry,channel:'file',phone:'',artifact:reversed}},error:null})} as unknown as WorkshopReadPort;
 assert.deepEqual((await new MessageHistoryService(filePort,async()=>a).prepare(scope,fileRequest)).artifact,reversed);
});
test('service rejects late identity changes, mixed snapshots and invalid outcomes or cancellation',async()=>{
 let actor:string|null=a;
 const port={rpc:async()=>{actor=null;return {data:{ok:true,replayed:false,data:entry},error:null};}} as unknown as WorkshopReadPort;
 await assert.rejects(new MessageHistoryService(port,async()=>actor).prepare(scope,request));
 const badPort={rpc:async()=>({data:{ok:true,replayed:false,data:{...entry,content_text:'Changed'}},error:null})} as unknown as WorkshopReadPort;
 await assert.rejects(new MessageHistoryService(badPort,async()=>a).prepare(scope,request));
 await assert.rejects(new MessageHistoryService(badPort,async()=>a).outcome(scope,id,'delivered' as never));
 const abort=new AbortController();abort.abort();await assert.rejects(new MessageHistoryService(badPort,async()=>a).list(scope,null,abort.signal));
});
test('history cancellation during identity checks does not dispatch or return a late result',async()=>{
 for(const pauseAt of [1,2]){
  let checks=0,calls=0,release!:()=>void,notify!:()=>void;const started=new Promise<void>(r=>{notify=r}),gate=new Promise<void>(r=>{release=r}),abort=new AbortController();
  const service=new MessageHistoryService({rpc:async()=>{calls++;return {data:{items:[],next_cursor:null},error:null}}} as unknown as WorkshopReadPort,async()=>{if(++checks===pauseAt){notify();await gate}return a});
  const pending=service.list(scope,null,abort.signal);await started;abort.abort();release();await assert.rejects(pending,{code:'REMOTE_ERROR'});assert.equal(calls,pauseAt===1?0:1);
 }
});
