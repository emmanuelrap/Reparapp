import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CustomerRecords} from './customer-records';
import {RecordDrafts} from './record-drafts';
import type {KeyValueStorage} from './storage';
const id='00000000-0000-4000-8000-000000000001',actor='00000000-0000-4000-8000-000000000002';
const request={business_id:id,operation_key:id,record_id:id,expected_version:1,kind:'customer' as const,fields:{name:'Persona',phone:null,address:null,internal_note:null}};
const entry={...request.fields,id,business_id:id,archived_at:null,created_at:'2026-10-06T12:00:00Z',updated_at:'2026-10-06T12:00:00Z',created_by:actor,updated_by:actor,version:2};
test('record adapter verifies exact saved identity, version, values and scope before clearing anything',async()=>{
 let payload:unknown={ok:true,replayed:false,data:{entry,kind:'customer',changed:true}};
 const service=new CustomerRecords({read:async()=>({data:[],error:null}),rpc:async(name,r)=>{assert.equal(name,'edit_customer_record');assert.deepEqual(r,request);return{data:payload,error:null};}},async()=>actor);
 assert.equal((await service.write(actor,request)).version,2);
 for(const bad of [{...entry,business_id:actor},{...entry,id:actor},{...entry,version:1},{...entry,name:'Other'}]){payload={ok:true,replayed:false,data:{entry:bad,kind:'customer',changed:true}};await assert.rejects(service.write(actor,request));}
 await assert.rejects(service.write(id,request),{code:'ACCESS_DENIED'});
});
test('record response is not accepted after the authenticated actor changes',async()=>{
 let current:string|null=actor;
 const service=new CustomerRecords({read:async()=>({data:[],error:null}),rpc:async()=>{current=id;return {data:{ok:true,replayed:false,data:{entry,kind:'customer',changed:true}},error:null};}},async()=>current);
 await assert.rejects(service.write(actor,request),{code:'SESSION_CHANGED'});
});
test('record drafts isolate actor/business/kind/record and retain pending requests across instances',async()=>{
 const map=new Map<string,string>();const storage:KeyValueStorage={async getItem(k){return map.get(k)??null;},async setItem(k,v){map.set(k,v);},async removeItem(k){map.delete(k);}};
 const drafts=new RecordDrafts(storage),scope={actorId:actor,businessId:id,kind:'customer' as const,recordId:id};
 const d={version:1 as const,expectedVersion:1,fields:{name:'Persona',phone:'',address:'',description:'',brand:'',model:'',plate:'',internal_note:''},pending:request};
 await drafts.write(scope,d);assert.deepEqual((await new RecordDrafts(storage).read(scope))?.pending,request);
 assert.equal(await drafts.read({...scope,kind:'vehicle'}),null);assert.equal(await drafts.read({...scope,actorId:id}),null);assert.equal(await drafts.read({...scope,recordId:actor}),null);
 assert.equal(await drafts.clear(scope),false);assert.ok(await drafts.read(scope));await drafts.clear(scope,id);assert.equal(await drafts.read(scope),null);
});
