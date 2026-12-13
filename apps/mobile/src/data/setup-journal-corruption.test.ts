import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SetupJournal} from './business-setup';

const id='00000000-0000-4000-8000-000000000001';
const intention={business_id:id,operation_key:id};
const normalize=(value:typeof intention)=>{if(!value||value.business_id!==id||value.operation_key!==id)throw Error('invalid');return value;};

test('setup journal does not replace or delete an empty corrupted entry',async()=>{
 let raw:string|null='',mutations=0;
 const journal=new SetupJournal({async getItem(){return raw;},async setItem(_k,v){mutations++;raw=v;},async removeItem(){mutations++;raw=null;}},normalize,'locations');
 for(const operation of [()=>journal.read(id,id),()=>journal.write(id,intention,id),()=>journal.clear(id,id,id)]){
  await assert.rejects(operation,{code:'STORAGE_ERROR'});assert.equal(raw,'');
 }
 assert.equal(mutations,0);
});

test('clearing an absent setup intent does not delete a later independent write',async()=>{
 let raw:string|null=null,removes=0;
 const journal=new SetupJournal({async getItem(){const before=raw;raw=JSON.stringify(intention);return before;},async setItem(_k,v){raw=v;},async removeItem(){removes++;raw=null;}},normalize,'locations');
 await journal.clear(id,id,id);assert.equal(removes,0);assert.deepEqual(JSON.parse(raw!),intention);
});
