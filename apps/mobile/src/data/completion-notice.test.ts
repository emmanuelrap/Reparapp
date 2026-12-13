import test from 'node:test';
import assert from 'node:assert/strict';
import {CompletionNoticeService} from './completion-notice';
import {decodeCompletionNotice,completionMessage} from '../domain/completion-notice';
import {defaultSettings} from '../domain/business-settings';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',event='00000000-0000-4000-8000-000000000003';
const scope={actorId:actor,businessId:biz,jobId:job},at='2026-10-06T12:00:00.123456+00:00';
const entry={event_id:event,business_id:biz,job_id:job,job_version:3,created_by:actor,created_at:at,snapshot:{customer_name:'Cliente',phone:null,vehicle_description:'Versa',workshop_name:'Taller',settings:defaultSettings()},snapshot_mode:'at_completion',handling:null,handled_by:null,handled_at:null};
test('completion decoder preserves event timestamp and exposes only allowed snapshot',()=>{
 const notice=decodeCompletionNotice(entry,biz,job);assert.equal(notice.created_at,at);assert.match(completionMessage(notice),/Cliente.*Versa/);
 for(const patch of [{business_id:job},{job_version:0},{snapshot_mode:'sent'},{handling:'used'},{snapshot:{...entry.snapshot,internal_notes:'private'}},{snapshot:{...entry.snapshot,phone:4}},{created_at:'yesterday'}])assert.throws(()=>decodeCompletionNotice({...entry,...patch},biz,job));
});
test('completion service handles empty/current/recovered suggestions and checks identity twice',async()=>{
 let current:string|null=actor,result:unknown={entry};
 const port={rpc:async()=>({data:result,error:null})} as unknown as WorkshopReadPort;
 const service=new CompletionNoticeService(port,async()=>current);assert.equal((await service.read(scope))?.event_id,event);
 result={entry:null};assert.equal(await service.read(scope),null);result={};await assert.rejects(service.read(scope));
 result={entry:{...entry,snapshot_mode:'recovered'}};assert.equal((await service.read(scope))?.snapshot_mode,'recovered');
 current=null;await assert.rejects(service.read(scope));current=actor;
 const changed={rpc:async()=>{current=null;return {data:{entry},error:null};}} as unknown as WorkshopReadPort;await assert.rejects(new CompletionNoticeService(changed,async()=>current).read(scope));
});
test('completion handling validates replay response, actor, exact event and observed handling',async()=>{
 let result:unknown={ok:true,replayed:true,data:{...entry,handling:'used',handled_by:actor,handled_at:at}};
 const port={rpc:async()=>({data:result,error:null})} as unknown as WorkshopReadPort;const service=new CompletionNoticeService(port,async()=>actor);
 assert.equal((await service.handle(scope,event,event,'used')).handling,'used');
 for(const data of [{...entry,handling:'dismissed',handled_by:actor,handled_at:at},{...entry,handling:'used',handled_by:biz,handled_at:at},{...entry,handling:'used',handled_by:actor,handled_at:at,event_id:biz}]){result={ok:true,replayed:false,data};await assert.rejects(service.handle(scope,event,event,'used'));}
 await assert.rejects(service.handle(scope,event,event,'sent' as never));
});
test('completion reads abort before RPC; missing SQL is setup, not an empty notice',async()=>{
 let calls=0;const port={rpc:async()=>{calls++;return {data:null,error:{code:'42883'}};}} as unknown as WorkshopReadPort;const service=new CompletionNoticeService(port,async()=>actor);
 const abort=new AbortController();abort.abort();await assert.rejects(service.read(scope,abort.signal));assert.equal(calls,0);await assert.rejects(service.read(scope),{code:'SETUP_REQUIRED'});
});
