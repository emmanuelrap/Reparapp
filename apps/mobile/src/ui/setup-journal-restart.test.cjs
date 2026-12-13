const test=require('node:test'),assert=require('node:assert/strict');
const {SetupJournal}=require('../data/business-setup.ts');
const {normalizeOwnerSetup,normalizeSectorChange}=require('../domain/business-setup.ts');
const {normalizeLocationRequest}=require('../domain/business-locations.ts');
test('a new setup journal instance recovers an intent persisted before a failed acknowledgement',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',operation='00000000-0000-4000-8000-000000000002';
 const cases=[
  {namespace:'owner',biz:'',normalize:normalizeOwnerSetup,request:{operation_key:operation,name:'Nombre',username:null,business_name:'Local',sector:'mobile',timezone:'America/Mexico_City',contact_phone:null}},
  {namespace:'sector',biz:actor,normalize:normalizeSectorChange,request:{business_id:actor,operation_key:operation,expected_version:2,sector:'mobile'}},
  {namespace:'location',biz:actor,normalize:normalizeLocationRequest,request:{business_id:actor,operation_key:operation,action:'create',name:'Local',timezone:'America/Mexico_City',sector:'mobile'}}
 ];
 for(const c of cases){
  const data=new Map();const storage={async getItem(k){return data.get(k)??null},async setItem(k,v){data.set(k,v);throw Error('lost acknowledgement')},async removeItem(k){data.delete(k)}};
  const first=new SetupJournal(storage,c.normalize,c.namespace);await assert.rejects(first.write(actor,c.request,c.biz));
  const reopened=new SetupJournal(storage,c.normalize,c.namespace);assert.deepEqual(await reopened.read(actor,c.biz),c.request);assert.equal(data.size,1);
 }
});
