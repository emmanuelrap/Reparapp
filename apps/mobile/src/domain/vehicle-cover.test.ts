import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decodeCover,normalizeCover,coverMessage,coverReadMessage} from './vehicle-cover';import {ItemError} from './job-items';
const id='00000000-0000-4000-8000-000000000001',actor='00000000-0000-4000-8000-000000000002';
const r={business_id:id,vehicle_id:id,operation_key:id,media_id:null,expected_version:0};
test('photo lookup errors do not imply a submitted change',()=>{
 assert.match(coverReadMessage(new Error('offline')),/consultar las fotos/i);
 for(const code of ['SETUP_REQUIRED','ACCESS_DENIED','REFERENCE_UNAVAILABLE','INVALID_DATA'])assert.doesNotMatch(coverReadMessage(new ItemError(code)),/cambio de foto|selección pendiente/i);
 assert.match(coverMessage(new Error('offline')),/no se confirmó el cambio/i);
});
test('cover requests preserve explicit removal and initial zero version, reject spoofing and absent media',()=>{
 assert.deepEqual(normalizeCover(r),r);
 for(const bad of [{...r,expected_version:-1},{...r,expected_version:0.5},{...r,media_id:undefined},{...r,media_id:'wrong'},{...r,updated_by:actor}])assert.throws(()=>normalizeCover(bad as typeof r));
});
test('cover decode separates no assignment from unavailable metadata and refuses cross-tenant/incomplete covers',()=>{
 assert.deepEqual(decodeCover({business_id:id,vehicle_id:id,version:0,media:null},id,actor),{business_id:id,vehicle_id:id,version:0,media:null});
 for(const bad of [{business_id:actor,vehicle_id:id,version:0,media:null},{business_id:id,vehicle_id:'wrong',version:0,media:null},{business_id:id,vehicle_id:id,version:-1,media:null},{business_id:id,vehicle_id:id,version:1}])assert.throws(()=>decodeCover(bad,id,actor));
});
