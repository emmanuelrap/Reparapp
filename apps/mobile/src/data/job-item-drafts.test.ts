import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JobItemDraftStore, type ItemDraft } from './job-item-drafts';
import { emptyItem, itemRequest } from '../domain/job-items';
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const scope = { actorId: id, businessId: id, jobId: id };
test('discard compares the snapshot reviewed at invocation despite later mutation',async()=>{
 const expected:ItemDraft={schema_version:1,fields:{...emptyItem('service'),name:'Original'},pending:null};
 let raw=JSON.stringify(expected),resume!:()=>void,started!:()=>void;const waiting=new Promise<void>(r=>{started=r}),gate=new Promise<void>(r=>{resume=r});
 const store=new JobItemDraftStore({async getItem(){started();await gate;return raw},async setItem(_k,v){raw=v},async removeItem(){raw='removed'}});
 const operation=store.discardIfUnchanged(scope,expected);await waiting;expected.fields.name='Posterior';raw=JSON.stringify(expected);resume();
 assert.equal(await operation,false);assert.equal(JSON.parse(raw).fields.name,'Posterior');
});
test('empty stored capture is corruption, not an absent draft or permission to overwrite', async () => {
  let raw: string | null = '', writes = 0, removals = 0;
  const store = new JobItemDraftStore({ async getItem() { return raw; }, async setItem(_k, v) { writes++; raw = v; }, async removeItem() { removals++; raw = null; } });
  const draft: ItemDraft = { schema_version: 1, fields: { ...emptyItem('service'), name: 'Prueba' }, pending: null };
  await assert.rejects(store.read(scope), { code: 'STORAGE_ERROR' });
  await assert.rejects(store.write(scope, draft), { code: 'STORAGE_ERROR' });
  await assert.rejects(store.releasePending(scope, id), { code: 'STORAGE_ERROR' });
  await assert.rejects(store.discardIfUnchanged(scope, draft), { code: 'STORAGE_ERROR' });
  await assert.rejects(store.clear(scope, id), { code: 'STORAGE_ERROR' });
  await assert.rejects(store.clear(scope), { code: 'STORAGE_ERROR' });
  assert.equal(raw, ''); assert.equal(writes, 0); assert.equal(removals, 0);
});
test('structurally invalid stored captures cannot be replaced or conditionally cleared', async () => {
  for (const invalid of ['{}', JSON.stringify({ schema_version: 1, fields: emptyItem('service'), pending: itemRequest({ ...emptyItem('service'), name: 'Ajeno' }, id, other, id) })]) {
    let raw: string | null = invalid, writes = 0, removals = 0;
    const store = new JobItemDraftStore({ async getItem() { return raw; }, async setItem(_k,v) { writes++; raw=v; }, async removeItem() { removals++; raw=null; } });
    const draft: ItemDraft = { schema_version: 1, fields: { ...emptyItem('service'), name: 'Prueba' }, pending: null };
    await assert.rejects(store.read(scope), { code: 'STORAGE_ERROR' });
    await assert.rejects(store.write(scope,draft), { code: 'STORAGE_ERROR' });
    await assert.rejects(store.releasePending(scope,id), { code: 'STORAGE_ERROR' });
    await assert.rejects(store.discardIfUnchanged(scope,draft), { code: 'STORAGE_ERROR' });
    await assert.rejects(store.clear(scope,id), { code: 'STORAGE_ERROR' });
    assert.equal(raw,invalid); assert.equal(writes,0); assert.equal(removals,0);
  }
});
test('an invalid incoming capture cannot corrupt an absent or valid stored draft', async () => {
  const valid: ItemDraft = { schema_version: 1, fields: { ...emptyItem('service'), name: 'Conservar' }, pending: null };
  for (const initial of [null, JSON.stringify(valid)]) {
    let raw: string | null = initial, writes = 0;
    const store = new JobItemDraftStore({ async getItem() { return raw; }, async setItem(_k,v) { writes++; raw=v; }, async removeItem() { raw=null; } });
    await assert.rejects(store.write(scope, {} as ItemDraft), { code: 'STORAGE_ERROR' });
    assert.equal(raw, initial); assert.equal(writes, 0);
  }
});
test('retrying the same valid pending request does not conflict because its properties were reordered', async () => {
  let raw: string | null = null;const store=new JobItemDraftStore({async getItem(){return raw},async setItem(_k,v){raw=v},async removeItem(){raw=null}});
  const fields={...emptyItem('service'),name:'Servicio ficticio'},pending=itemRequest(fields,id,id,id),reordered=Object.fromEntries(Object.entries(pending).reverse()) as typeof pending;
  const draft: ItemDraft={schema_version:1,fields,pending:reordered};await store.write(scope,draft);await store.write(scope,draft);const restored=await store.read(scope);assert.equal(restored?.pending?.operation_key,id);await store.write(scope,restored!);
});
test('drafts serialize edits eagerly, scope actor/business/job and preserve a frozen request', async () => {
  const data = new Map<string, string>();
  const store = new JobItemDraftStore({ async getItem(k) { return data.get(k) ?? null; }, async setItem(k,v) { data.set(k,v); }, async removeItem(k) { data.delete(k); } });
  const d: ItemDraft = { schema_version: 1, fields: { ...emptyItem('service'), name: 'Cambio' }, pending: null };
  d.pending = itemRequest(d.fields, id, id, id);
  const writing = store.write(scope, d); d.fields.name = 'Otra edición'; await writing;
  assert.equal((await store.read(scope))?.fields.name, 'Cambio'); assert.equal((await store.read(scope))?.pending?.name, 'Cambio');
  for (const s of [{ ...scope, actorId: other }, { ...scope, businessId: other }, { ...scope, jobId: other }]) assert.equal(await store.read(s), null);
  assert.equal(await store.clear(scope),false);assert.ok(await store.read(scope));await store.clear(scope,id); assert.equal(await store.read(scope), null);
});
test('storage failure and invalid/wrong-scope pending request fail closed', async () => {
  let value = 'invalid'; const store = new JobItemDraftStore({ async getItem() { return value; }, async setItem() { throw Error(); }, async removeItem() { throw Error(); } });
  await assert.rejects(store.read(scope), { code: 'STORAGE_ERROR' });
  const d: ItemDraft = { schema_version: 1, fields: { ...emptyItem('service'), name: 'Cambio' }, pending: itemRequest({ ...emptyItem('service'), name: 'Cambio' }, id, other, id) };
  value = JSON.stringify(d); await assert.rejects(store.read(scope), { code: 'STORAGE_ERROR' }); await assert.rejects(store.write(scope, d), { code: 'STORAGE_ERROR' });
});
test('late confirmed cleanup cannot delete a newer capture in the same scope', async () => {
  const data = new Map<string, string>();
  const store = new JobItemDraftStore({ async getItem(k) { return data.get(k) ?? null; }, async setItem(k,v) { data.set(k,v); }, async removeItem(k) { data.delete(k); } });
  const fields = { ...emptyItem('service'), name: 'Cambio' };
  await store.write(scope, { schema_version: 1, fields, pending: itemRequest(fields, id, id, id) });
  await store.clear(scope, id); assert.equal(await store.read(scope), null);
  await store.write(scope, { schema_version: 1, fields: { ...fields, name: 'Radiador' }, pending: null });
  await store.clear(scope, id); assert.equal((await store.read(scope))?.fields.name, 'Radiador');
});

test('compact service capture retains hidden description, note and guarantee after restore and price edit', async () => {
  const data = new Map<string, string>();
  const storage = { async getItem(k: string) { return data.get(k) ?? null; }, async setItem(k: string, v: string) { data.set(k,v); }, async removeItem(k: string) { data.delete(k); } };
  const store = new JobItemDraftStore(storage);
  await store.write(scope, { schema_version: 1, fields: { ...emptyItem('service', true), name: 'Aceite', description: 'Incluye filtro', note: 'Revisar fuga', warrantyMonths: '3', coverage: 'Mano de obra', exclusions: 'Mal uso' }, pending: null });
  const restored = (await new JobItemDraftStore(storage).read(scope))!;
  const pending = itemRequest({ ...restored.fields, price: '350' }, id, id, id);
  assert.equal(pending.description, 'Incluye filtro'); assert.equal(pending.note, 'Revisar fuga');
  assert.equal(pending.warranty_months, 3); assert.equal(pending.warranty_exclusions, 'Mal uso');
  assert.equal(pending.unit_price_cents, 35000); assert.equal(pending.save_template, true);
});
