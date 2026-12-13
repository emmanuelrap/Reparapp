import {test} from 'node:test';import assert from 'node:assert/strict';import {CoverDrafts} from './vehicle-cover';
test('cover intention cannot be overwritten or cleared by a different operation',async()=>{
 const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id,vehicleId:id};let raw:string|null=null;
 const storage={async getItem(){return raw},async setItem(_k:string,v:string){raw=v},async removeItem(){raw=null}},a=new CoverDrafts(storage),b=new CoverDrafts(storage);
 const request={business_id:id,vehicle_id:id,operation_key:id,media_id:null,expected_version:1};
 await a.write(scope,request);await b.write(scope,request);await assert.rejects(b.write(scope,{...request,operation_key:other}),{code:'OPERATION_PENDING'});
 assert.equal(await b.clear(scope,other),false);assert.deepEqual(await a.read(scope),request);assert.equal(await b.clear(scope,id),true);assert.equal(await a.read(scope),null);
});
