import test from 'node:test';import assert from 'node:assert/strict';
import {MessageDrafts} from './customer-message';import {CompletionActions} from './completion-action';
import {decodeCompletionNotice} from '../domain/completion-notice';import {defaultSettings} from '../domain/business-settings';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',event='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004',scope={actorId:actor,businessId:biz,jobId:job};
test('saved contact survives message draft and completion acknowledgement',async()=>{
 const values=new Map<string,string>(),storage={async getItem(k:string){return values.get(k)??null},async setItem(k:string,v:string){values.set(k,v)},async removeItem(k:string){values.delete(k)}};
 const drafts=new MessageDrafts(storage),phone='📞'.repeat(30);
 const before={phone,text:'Borrador',template:'progress' as const,includeSummary:false,lastAttempt:null};
 await drafts.write(scope,before);assert.equal((await drafts.read(scope))?.phone,phone);
 const notice=decodeCompletionNotice({event_id:event,business_id:biz,job_id:job,job_version:3,created_by:actor,created_at:'2026-10-06T12:00:00Z',snapshot:{customer_name:'Cliente',phone,vehicle_description:'Equipo',workshop_name:'Taller',settings:defaultSettings()},snapshot_mode:'at_completion',handling:null,handled_by:null,handled_at:null},biz,job);
 let calls=0;const actions=new CompletionActions(storage,drafts,{handle:async()=>{calls++;return {...notice,handling:'used' as const,handled_by:actor,handled_at:'2026-10-06T12:00:01Z'}}});
 await actions.begin(scope,notice,'used',op,before);assert.equal(calls,1);assert.equal((await drafts.read(scope))?.phone,phone);
 await assert.rejects(drafts.write(scope,{...before,phone:'📞'.repeat(41)}),{code:'STORAGE_ERROR'});
});
