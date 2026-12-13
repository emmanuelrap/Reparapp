import test from 'node:test';import assert from 'node:assert/strict';
import {WarrantyClaims,normalizeClaim,type ClaimRequest} from './warranty-claims';import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',business='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',item='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
const scope={actorId:actor,businessId:business,jobId:job};
test('claim response accepts problem text within Unicode character limit on read and write',async()=>{
 const problem='🔧'.repeat(1200);
 const request:ClaimRequest={business_id:business,job_id:job,operation_key:op,action:'create',claim_id:null,item_id:item,expected_version:null,problem,status:'received',resolution:null};
 const entry={id:op,business_id:business,job_id:job,item_id:item,problem,status:'received',resolution:null,version:1,created_by:actor,updated_by:actor,created_at:'2026-10-07T10:00:00Z',updated_at:'2026-10-07T10:00:00Z',snapshot:{name:'Servicio',kind:'service',item_version:1,months:3,coverage:null,exclusions:null,store:null,started_on:null}};
 const service=new WarrantyClaims({rpc:async(name:string)=>({data:name==='read_warranty_claims'?{entries:[entry]}:{ok:true,replayed:false,data:entry},error:null})} as unknown as WorkshopReadPort,async()=>actor);
 assert.equal(normalizeClaim(request).problem,problem);
 assert.equal((await service.write(scope,request)).problem,problem);
 assert.equal((await service.read(scope))[0].problem,problem);
 assert.throws(()=>normalizeClaim({...request,problem:'🔧'.repeat(2001)}),{code:'VALIDATION_ERROR'});
});
