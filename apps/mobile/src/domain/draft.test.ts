import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { DraftStore, ReceptionDraftSession, emptyFields, requestFromDraft, type Draft } from './draft';
import { DomainError } from './types';
import type { KeyValueStorage } from '../data/storage';

class Storage implements KeyValueStorage {
  values = new Map<string, string>();
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) { this.values.set(key, value); }
  async removeItem(key: string) { this.values.delete(key); }
}
const session = { actor_id: '00000000-0000-4000-8000-000000000011',
  business_id: '00000000-0000-4000-8000-000000000001' };
function draft(): Draft {
  return { schema_version: 1, ...session, operation_key: randomUUID(), pending_request: null,
    fields: { ...emptyFields(), name: 'Cliente ficticio', description: 'Auto ficticio', intakeReason: 'Problema reportado' } };
}
test('invalid stored reception captures are never replaced or discarded',async()=>{
 const d=draft();
 for(const raw of ['', '{}', 'null', JSON.stringify({...d,pending_request:undefined}), JSON.stringify({...d,fields:{...d.fields,name:null}})]){
  let value:string|null=raw,mutations=0;
  const store=new DraftStore({async getItem(){return value},async setItem(_k,v){mutations++;value=v},async removeItem(){mutations++;value=null}});
  for(const action of [()=>store.read(session),()=>store.write(session,d),()=>store.replaceIfUnchanged(session,null,d),()=>store.clear(session,d),()=>store.releasePending(session,d.operation_key)]){
   await assert.rejects(action(),{code:'STORAGE_ERROR'});assert.equal(value,raw);assert.equal(mutations,0);
  }
 }
});
test('invalid new reception captures never replace an existing valid capture',async()=>{
 const storage=new Storage(),store=new DraftStore(storage),existing=draft();await store.write(session,existing);
 const invalid={...existing,fields:{...existing.fields,name:null}} as unknown as Draft;
 await assert.rejects(store.write(session,invalid),{code:'STORAGE_ERROR'});
 await assert.rejects(store.replaceIfUnchanged(session,existing,invalid),{code:'STORAGE_ERROR'});
 assert.deepEqual(await store.read(session),existing);
});
test('draft survives store reconstruction, isolated by actor/business', async () => {
  const storage = new Storage(); const store = new DraftStore(storage); const d = draft();
  await store.write(session, d);
  assert.deepEqual(await new DraftStore(storage).read(session), d);
  assert.equal(await store.read({ ...session, actor_id: 'other-actor' }), null);
  assert.equal(await store.read({ ...session, business_id: 'other-business' }), null);
});
test('foreign draft writes cannot corrupt a valid capture in the target scope',async()=>{
 const store=new DraftStore(new Storage()),original=draft();await store.write(session,original);
 for(const patch of [{actor_id:'other-actor'},{business_id:'other-business'},{pending_request:{...requestFromDraft(original),business_id:'00000000-0000-4000-8000-000000000002'}}]){
  await assert.rejects(store.write(session,{...original,...patch}),{code:'STORAGE_ERROR'});
  assert.deepEqual(await store.read(session),original);
 }
});
test('queued drafts capture values eagerly and latest write wins', async () => {
  const store = new DraftStore(new Storage()); const d = draft();
  const first = store.write(session, d);
  d.fields.intakeReason = 'Cambio posterior';
  await first;
  assert.equal((await store.read(session))!.fields.intakeReason, 'Problema reportado');
  await store.write(session, d);
  assert.equal((await store.read(session))!.fields.intakeReason, 'Cambio posterior');
});
test('pending intent retains exact normalized payload and operation key after restart', async () => {
  const storage = new Storage(); const store = new DraftStore(storage); const d = draft();
  d.pending_request = requestFromDraft(d);
  await store.write(session, d);
  const recovered = (await new DraftStore(storage).read(session))!;
  assert.deepEqual(recovered.pending_request, requestFromDraft(d));
  assert.equal(recovered.pending_request!.operation_key, d.operation_key);
  await store.clear(session,d);
  assert.equal(await store.read(session), null);
});
test('validation failure preserves partial capture for correction', async () => {
  const store = new DraftStore(new Storage()); const d = draft(); d.fields.name = ' ';
  await store.write(session, d);
  assert.throws(() => requestFromDraft(d), (e: unknown) => e instanceof DomainError && e.field === 'customer.name');
  assert.equal((await store.read(session))!.fields.description, 'Auto ficticio');
});
test('discard drains queued writes without recreating the cleared draft', async () => {
  const storage = new Storage(); const store = new DraftStore(storage); const d = draft();
  const writing = store.write(session, d);
  const clearing = store.clear(session,d);
  await Promise.all([writing, clearing]);
  assert.equal(await new DraftStore(storage).read(session), null);
});

test('requested services including partial input survive reconstruction and pending intent freezes list',async()=>{
  const store=new DraftStore(new Storage());const d=draft();
  d.fields.requestedServices=[{key:randomUUID(),templateId:'',name:'Aceite',description:'',price:'',warrantyMonths:null,coverage:null,exclusions:null}];
  await store.write(session,d);assert.deepEqual((await store.read(session))?.fields.requestedServices,d.fields.requestedServices);
  d.pending_request=requestFromDraft(d);d.fields.requestedServices[0].name='Edited later';await store.write(session,d);
  const loaded=await store.read(session);assert.equal(loaded?.pending_request?.requested_services?.[0].name,'Aceite');assert.equal(loaded?.fields.requestedServices?.[0].name,'Edited later');
});

test('reception intent rejects stale capture and clears or releases only matching draft',async()=>{const storage=new Storage(),one=new DraftStore(storage),two=new DraftStore(storage),d=draft(),pending={...d,pending_request:requestFromDraft(d)};await one.write(session,pending);await two.write(session,pending);await assert.rejects(two.write(session,d),{code:'DRAFT_CONFLICT'});assert.equal(await two.clear(session,d),false);assert.equal(await one.releasePending(session,randomUUID()),null);assert.deepEqual(await one.read(session),pending);assert.deepEqual(await one.releasePending(session,d.operation_key),d);assert.equal(await two.clear(session,d),true);});

test('reception sessions do not overwrite a newer unsent capture',async()=>{const storage=new Storage(),store=new DraftStore(storage),d=draft();await store.write(session,d);const a=new ReceptionDraftSession(store),b=new ReceptionDraftSession(store),first=(await a.initialize(session))!,stale=(await b.initialize(session))!;const next={...first,fields:{...first.fields,name:'Más reciente'}};await a.write(session,next);await assert.rejects(b.write(session,{...stale,fields:{...stale.fields,phone:'123'}}),{code:'DRAFT_CONFLICT'});assert.deepEqual(await store.read(session),next);});

test('reception session recovers a write persisted before local failure',async()=>{let raw:string|null=null,fail=true;const storage:KeyValueStorage={async getItem(){return raw},async setItem(_k,value){raw=value;if(fail){fail=false;throw Error('failure after persistence')}},async removeItem(){raw=null}},store=new DraftStore(storage),editor=new ReceptionDraftSession(store),d=draft(),pending={...d,pending_request:requestFromDraft(d)};assert.equal(await editor.initialize(session),null);await assert.rejects(editor.write(session,pending),{code:'STORAGE_ERROR'});assert.deepEqual(await store.read(session),pending);await editor.write(session,pending);assert.deepEqual(await store.read(session),pending);assert.equal(await editor.clear(session,pending),true);assert.equal(await store.read(session),null);});
