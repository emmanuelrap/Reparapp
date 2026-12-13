import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeRecordRequest} from './customer-records';
const id='00000000-0000-4000-8000-000000000001';
const base={business_id:id,operation_key:id,record_id:id,expected_version:1,kind:'customer' as const,fields:{name:'  Persona  ',phone:'',address:null,internal_note:null}};
test('record edits normalize blank optional values, preserve meaningful zero-like strings',()=>{
 assert.deepEqual(normalizeRecordRequest(base).fields,{name:'Persona',phone:null,address:null,internal_note:null});
 assert.equal(normalizeRecordRequest({...base,fields:{...base.fields,phone:'0'}}).fields.phone,'0');
});
test('record edits cannot change ownership, identity, absent fields, or invalid lengths/versions',()=>{
 for(const change of [{fields:{...base.fields,customer_id:id}},{fields:{name:'Only'}},{fields:{...base.fields,name:''}},{fields:{...base.fields,phone:'x'.repeat(41)}},{expected_version:0},{expected_version:1.5},{kind:'other'},{business_id:'wrong'}])assert.throws(()=>normalizeRecordRequest({...base,...change} as typeof base));
});
test('vehicle fields have own limits and cannot mix client fields',()=>{
 const r={...base,kind:'vehicle' as const,fields:{description:'Auto',brand:'Nissan',model:null,plate:null,internal_note:null}};
 assert.equal(normalizeRecordRequest(r).fields.description,'Auto');assert.throws(()=>normalizeRecordRequest({...r,fields:{...r.fields,phone:null}}));
});
