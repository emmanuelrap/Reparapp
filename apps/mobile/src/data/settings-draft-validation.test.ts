import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SettingsDrafts,type SettingsDraft} from './business-settings';
import {defaultSettings} from '../domain/business-settings';

const actorId='00000000-0000-4000-8000-000000000002',businessId='00000000-0000-4000-8000-000000000001';
const scope={actorId,businessId};
const original:SettingsDraft={expectedVersion:0,fields:{...defaultSettings(),signature:'Firma conservada'},pending:null};
const pending={business_id:businessId,operation_key:actorId,expected_version:0,fields:original.fields};
function fixture(){
 const map=new Map<string,string>();let writes=0;
 const storage={async getItem(k:string){return map.get(k)??null;},async setItem(k:string,v:string){writes++;map.set(k,v);},async removeItem(k:string){map.delete(k);}};
 return {store:new SettingsDrafts(storage),map,writes:()=>writes};
}

test('invalid draft never replaces a valid settings capture',async()=>{
 const f=fixture();await f.store.write(scope,original);const raw=Array.from(f.map.values())[0];
 const invalid=[null,{}, {...original,expectedVersion:-1},{...original,expectedVersion:2147483647},
  {...original,fields:{...original.fields,address:'x'.repeat(501)}},
  {...original,fields:{...original.fields,include_summary_default:'yes'}},
  {...original,fields:{...original.fields,unknown:'value'}}];
 for(const d of invalid){await assert.rejects(f.store.write(scope,d as SettingsDraft),{code:'STORAGE_ERROR'});assert.equal(Array.from(f.map.values())[0],raw);}
 assert.equal(f.writes(),1);assert.deepEqual(await f.store.read(scope),original);
});

test('foreign, incompatible and invalid pending settings requests preserve original capture',async()=>{
 const f=fixture();await f.store.write(scope,original);
 for(const change of [{business_id:actorId},{expected_version:1},{operation_key:'invalid'},
  {fields:{...original.fields,signature:'Other'}},{fields:{...original.fields,template_received:'{unknown}'}}]){
  await assert.rejects(f.store.write(scope,{...original,pending:{...pending,...change}}),{code:'STORAGE_ERROR'});
  assert.deepEqual(await f.store.read(scope),original);
 }
 assert.equal(f.writes(),1);
});

test('partial template and whitespace stay exact in non-pending capture',async()=>{
 const f=fixture();const draft={...original,fields:{...original.fields,signature:'  Firma  ',template_received:' Hola {clien '}};
 await f.store.write(scope,draft);assert.deepEqual(await f.store.read(scope),draft);
});

test('queued settings validation uses the snapshot at invocation and recovers after rejection',async()=>{
 let unblock!:()=>void;const blocked=new Promise<void>(resolve=>{unblock=resolve;});
 let raw:string|null=null;
 const store=new SettingsDrafts({async getItem(){await blocked;return raw;},async setItem(_k,v){raw=v;},async removeItem(){raw=null;}});
 const read=store.read(scope);
 const draft={...original,fields:{...original.fields}};const write=store.write(scope,draft);draft.fields.signature='Later edit';
 const invalid=store.write(scope,{...original,expectedVersion:-1});
 const rejected=assert.rejects(invalid,{code:'STORAGE_ERROR'});
 unblock();await read;await write;await rejected;
 assert.deepEqual(await store.read(scope),original);
 await store.write(scope,{...original,pending});assert.equal((await store.read(scope))?.pending?.operation_key,actorId);
});

test('unserializable settings draft rejects through storage contract without writing',async()=>{
 const f=fixture();await f.store.write(scope,original);
 const circular={...original} as SettingsDraft&{cycle?:unknown};circular.cycle=circular;
 await assert.rejects(async()=>f.store.write(scope,circular),{code:'STORAGE_ERROR'});
 assert.equal(f.writes(),1);assert.deepEqual(await f.store.read(scope),original);
});

test('clearing an absent capture does not remove a later independent write',async()=>{
 let raw:string|null=null,removed=0;
 const store=new SettingsDrafts({async getItem(){const before=raw;raw=JSON.stringify(original);return before;},async setItem(_key,value){raw=value;},async removeItem(){removed++;raw=null;}});
 assert.equal(await store.clear(scope),true);
 assert.equal(removed,0);assert.deepEqual(JSON.parse(raw!),original);
});

test('empty corrupted storage is never treated as an absent capture or overwritten',async()=>{
 let raw:string|null='';let mutations=0;
 const store=new SettingsDrafts({async getItem(){return raw;},async setItem(_key,value){mutations++;raw=value;},async removeItem(){mutations++;raw=null;}});
 const operations=[()=>store.read(scope),()=>store.write(scope,original),()=>store.writeIfUnchanged(scope,null,original),()=>store.releasePending(scope,actorId),()=>store.discardIfUnchanged(scope,original),()=>store.replaceIfUnchanged(scope,original,original),()=>store.clear(scope),()=>store.clear(scope,actorId)];
 for(const operation of operations){await assert.rejects(operation,{code:'STORAGE_ERROR'});assert.equal(raw,'');}
 assert.equal(mutations,0);
});

test('queued settings discard uses the capture selected at invocation',async()=>{
 const f=fixture();const selected={...original,fields:{...original.fields,signature:'Primera'}};await f.store.write(scope,selected);
 const discard=f.store.discardIfUnchanged(scope,selected);selected.fields.signature='Edición posterior';
 assert.equal(await discard,true);assert.equal(await f.store.read(scope),null);
});

test('queued settings replacement freezes both original and replacement',async()=>{
 const f=fixture();const previous={...original,fields:{...original.fields,signature:'Primera'}},next={...original,fields:{...original.fields,signature:'Segunda'}};await f.store.write(scope,previous);
 const replacement=f.store.replaceIfUnchanged(scope,previous,next);previous.fields.signature='Modificada';next.fields.signature='Posterior';
 assert.equal(await replacement,true);assert.equal((await f.store.read(scope))?.fields.signature,'Segunda');
});

test('a changed caller reference cannot authorize discarding another capture',async()=>{
 const f=fixture();const selected={...original,fields:{...original.fields,signature:'Primera'}},other={...original,fields:{...original.fields,signature:'Otro borrador'}};
 await f.store.write(scope,other);const discard=f.store.discardIfUnchanged(scope,selected);selected.fields.signature='Otro borrador';
 assert.equal(await discard,false);assert.deepEqual(await f.store.read(scope),other);
});
