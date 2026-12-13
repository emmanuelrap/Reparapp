import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createSeed } from './seed';
import { WorkshopReader, workshopErrorMessage, type ReadQuery, type WorkshopReadPort } from './workshop-read';
import { emptyItem, itemRequest } from '../domain/job-items';

const seed = createSeed();
const member = seed.business_members.find(m => m.role === 'owner' && m.is_active)!;
const actor = member.user_id, business = member.business_id;
const row = seed.jobs.find(j => j.business_id === business)!;
const profile = { id: actor, name: 'Persona de prueba', username: null };
function job() {
  const link = seed.job_vehicle_details.find(v => v.job_id === row.id)!;
  return { ...row, customer: seed.customers.find(c => c.id === row.customer_id),
    vehicle_detail: { ...link, vehicle: seed.vehicles.find(v => v.id === link.vehicle_id) } };
}
type Override = (table: string, query: ReadQuery) => unknown | undefined;
function setup(override?: Override,rpc?:WorkshopReadPort['rpc']) {
  const calls: { table: string; query: ReadQuery; signal?: AbortSignal }[] = [];
  const port: WorkshopReadPort = { rpc,async read(table, query, signal) {
    calls.push({ table, query, signal });
    const custom = override?.(table, query);
    if (custom !== undefined) return { data: custom, error: null };
    return { data: table === 'profiles' ? [profile] : table === 'business_members' ?
      [{ ...member, business: seed.businesses.find(b => b.id === business) }] :
      table === 'jobs' ? [job()] : seed.job_events.filter(e => e.job_id === row.id), error: null };
  } };
  return { reader: new WorkshopReader(port), calls };
}

test('diagnosis RPC uses plain request; lost response retries same key and validates exact receipt',async()=>{
 const request={business_id:business,job_id:row.id,operation_key:actor,expected_version:1,changes:{diagnosis:'Fuga'},reason:null};let attempts=0;
 const {reader}=setup(undefined,async(name,payload)=>{assert.equal(name,'update_job_details');assert.deepEqual(payload,request);if(++attempts===1)throw Error('lost reply');return {error:null,data:{ok:true,replayed:true,data:{job_id:row.id,job_version:2,changed:true,changes:{diagnosis:'Fuga'}}}};});
 await assert.rejects(reader.updateDetails(actor,request),{code:'REMOTE_ERROR'});assert.equal((await reader.updateDetails(actor,request)).job_version,2);assert.equal(attempts,2);
 const bad=setup(undefined,async()=>({error:null,data:{ok:true,replayed:false,data:{job_id:row.id,job_version:2,changed:true,changes:{diagnosis:'Wrong'}}}})).reader;await assert.rejects(bad.updateDetails(actor,request),{code:'INVALID_DATA'});
});
test('diagnosis rejects a definitive remote error after access changes',async()=>{
 let active=true;const request={business_id:business,job_id:row.id,operation_key:actor,expected_version:1,changes:{diagnosis:'Fuga'},reason:null};
 const {reader}=setup(table=>table==='business_members'&&!active?[]:undefined,async()=>{active=false;return {data:null,error:{code:'P0001',message:'VERSION_CONFLICT'}};});
 await assert.rejects(reader.updateDetails(actor,request),{code:'NO_ACCESS'});
});
test('search validates all rows, cancellation and microsecond cursor order without wrapping p_request twice',async()=>{
 const olderId='ffffffff-ffff-4fff-8fff-ffffffffffff';
 const signal=new AbortController().signal,one=job(),two={...job(),id:olderId,created_at:'2026-10-06T12:00:00.000001+00:00',vehicle_detail:{...job().vehicle_detail,job_id:olderId}};
 one.created_at='2026-10-06T12:00:00.000002+00:00';
 const {reader}=setup(undefined,async(name,request,s)=>{assert.equal(name,'search_workshop_jobs');assert.equal(request.term,'ABC');assert.equal(request.business_id,business);assert.ok(!Object.hasOwn(request,'p_request'));assert.equal(s,signal);return {error:null,data:[one,two]};});
 assert.equal((await reader.searchJobs(actor,business,' ABC ',null,signal)).items.length,2);
 for(const data of [[two,one],[one,{...two,business_id:actor}],[one,one],Array(22).fill(one)])await assert.rejects(setup(undefined,async()=>({error:null,data})).reader.searchJobs(actor,business,'ABC',null,signal),{code:'INVALID_DATA'});
 await assert.rejects(setup(undefined,async()=>({data:null,error:{code:'42883'}})).reader.searchJobs(actor,business,'ABC',null,signal),{code:'SETUP_REQUIRED'});
 await assert.rejects(setup(undefined,async()=>({data:null,error:{code:'PGRST301'}})).reader.searchJobs(actor,business,'ABC',null,signal),{code:'NO_ACCESS'});
});
test('job items reads preserve actor/tenant/job scope, cancellation, full bounded totals and snapshot validation', async () => {
  const normalized = itemRequest({ ...emptyItem('service'), name: 'Cambio', price: '250' }, business, row.id, actor);
  const { operation_key, save_template, ...fields } = normalized;
  const item = { ...fields, id: actor, created_by: actor, created_at: row.created_at };
  const { reader, calls } = setup(table => table === 'job_items' ? [item] : undefined);
  const signal = new AbortController().signal;
  const result = await reader.jobItems(actor, business, row.id, signal);
  assert.equal(result[0].unit_price_cents, 25000); assert.deepEqual(calls.at(-1)!.query.equals, { business_id: business, job_id: row.id });
  assert.equal(calls.at(-1)!.query.limit, 501); assert.equal(calls.at(-1)!.signal, signal);
  for (const changed of [{ business_id: actor }, { job_id: actor }, { quantity_milli: 1001 }, { unit_price_cents: '25000' }]) {
    await assert.rejects(setup(table => table === 'job_items' ? [{ ...item, ...changed }] : undefined).reader.jobItems(actor, business, row.id), { code: 'INVALID_DATA' });
  }
  await assert.rejects(setup(table => table === 'job_items' ? Array(501).fill(item) : undefined).reader.jobItems(actor, business, row.id), { code: 'INVALID_DATA' });
});
test('service template reads reject foreign and incomplete snapshots, return empty catalog explicitly', async () => {
  const template = { id: actor, business_id: business, name: 'Cambio', description: null, unit_price_cents: null,
    warranty_months: null, warranty_coverage: null, warranty_exclusions: null };
  assert.equal((await setup(table => table === 'service_templates' ? [template] : undefined).reader.serviceTemplates(actor, business))[0].unit_price_cents, null);
  assert.deepEqual(await setup(table => table === 'service_templates' ? [] : undefined).reader.serviceTemplates(actor, business), []);
  await assert.rejects(setup(table => table === 'service_templates' ? [{ ...template, business_id: actor }] : undefined).reader.serviceTemplates(actor, business), { code: 'INVALID_DATA' });
  await assert.rejects(setup(table => table === 'service_templates' ? Array(501).fill(template) : undefined).reader.serviceTemplates(actor, business), { code: 'INVALID_DATA' });
});
test('item-added events retain snapshots in history and history does not silently truncate', async () => {
  const first = seed.job_events.find(e => e.job_id === row.id)!;
  const event = { ...first, event_type: 'job_details_updated', data: { action: 'item_added', item_id: actor, kind: 'service' }, job_version: 2 };
  const result = await setup(table => table === 'job_events' ? [event] : undefined).reader.detail(actor, business, row.id);
  assert.equal(result.events[0].data.action, 'item_added');
  await assert.rejects(setup(table => table === 'job_events' ? Array(601).fill(event) : undefined).reader.detail(actor, business, row.id), { code: 'INVALID_DATA' });
});
test('own profile and active memberships form access without JWT metadata', async () => {
  const { reader, calls } = setup();
  const access = await reader.access(actor);
  assert.equal(access.profile.id, actor); assert.equal(access.workshops[0].id, business);
  assert.equal(access.workshops[0].role, 'owner');
  assert.deepEqual(calls[1].query.equals, { user_id: actor, is_active: true });
});
test('missing profile blocks membership query; no active memberships remains explicit empty access', async () => {
  const missing = setup(table => table === 'profiles' ? [] : undefined);
  await assert.rejects(missing.reader.access(actor), { code: 'NO_PROFILE' });
  assert.equal(missing.calls.length, 1);
  assert.deepEqual((await setup(table => table === 'business_members' ? [] : undefined).reader.access(actor)).workshops, []);
});
test('cross-user, inactive, unknown role and mismatched workshop payloads are rejected', async () => {
  for (const change of [{ user_id: 'wrong-user' }, { is_active: false }, { role: 'admin' }, { business_id: seed.businesses.find(b => b.id !== business)!.id }]) {
    const { reader } = setup(table => table === 'business_members' ? [{ ...member, ...change, business: seed.businesses.find(b => b.id === business) }] : undefined);
    await assert.rejects(reader.access(actor), { code: 'INVALID_DATA' });
  }
});
test('multiple workshops preserve per-workshop roles and detect duplicate memberships', async () => {
  const other = seed.businesses.find(b => b.id !== business)!;
  const memberships = [{ ...member, business: seed.businesses.find(b => b.id === business) },
    { ...member, business_id: other.id, role: 'operator', business: other }];
  const access = await setup(table => table === 'business_members' ? memberships : undefined).reader.access(actor);
  assert.deepEqual(access.workshops.map(b => b.role), ['owner', 'operator']);
  await assert.rejects(setup(table => table === 'business_members' ? [memberships[0], memberships[0]] : undefined).reader.access(actor), { code: 'INVALID_DATA' });
});
test('access re-read reflects revocation and role changes without retaining another business',async()=>{
 const other=seed.businesses.find(b=>b.id!==business)!;
 let memberships=[{...member,business:seed.businesses.find(b=>b.id===business)!},{...member,business_id:other.id,role:'operator',business:other}];
 const {reader,calls}=setup(table=>table==='business_members'?memberships:undefined);
 assert.deepEqual((await reader.access(actor)).workshops.map(w=>w.role),['owner','operator']);
 memberships=[{...member,business_id:other.id,role:'operator',business:other}];
 const current=await reader.access(actor);assert.equal(current.workshops.length,1);assert.equal(current.workshops[0].id,other.id);assert.equal(current.workshops[0].role,'operator');
 await assert.rejects(reader.list(actor,business),{code:'NO_ACCESS'});assert.ok(!calls.some(c=>c.table==='jobs'));
 memberships=[{...member,business_id:other.id,role:'owner',business:other}];assert.equal((await reader.access(actor)).workshops[0].role,'owner');
 memberships=[];assert.deepEqual((await reader.access(actor)).workshops,[]);
});
test('list reauthorizes membership and scopes bounded keyset reads to business', async () => {
  const { reader, calls } = setup();
  const cursor = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', created_at: row.created_at };
  const controller = new AbortController();
  const page = await reader.list(actor, business, cursor, controller.signal);
  assert.equal(page.items[0].customer.id, row.customer_id);
  const call = calls.at(-1)!;
  assert.equal(call.query.limit, 21); assert.deepEqual(call.query.after, cursor);
  assert.deepEqual(call.query.equals, { business_id: business }); assert.equal(call.signal, controller.signal);
  assert.deepEqual(call.query.order?.map(o => o.column), ['created_at', 'id']);
});
test('revoked or unauthorized workshop blocks job query', async () => {
  const { reader, calls } = setup(table => table === 'business_members' ? [] : undefined);
  await assert.rejects(reader.list(actor, business), { code: 'NO_ACCESS' });
  assert.ok(!calls.some(c => c.table === 'jobs'));
});
test('pagination returns twenty items and both fields of the next cursor', async () => {
  const rows = Array.from({ length: 21 }, (_, n) => {
    const value = job(), id = '00000000-0000-4000-8000-' + String(200 - n).padStart(12, '0');
    return { ...value, id, vehicle_detail: { ...value.vehicle_detail, job_id: id } };
  });
  const page = await setup(table => table === 'jobs' ? rows : undefined).reader.list(actor, business);
  assert.equal(page.items.length, 20);
  assert.deepEqual(page.next_cursor, { id: rows[19].id, created_at: rows[19].created_at });
});

test('list rejects malformed overflow rows, excessive pages, duplicates and broken cursor order', async () => {
  const rows = Array.from({ length: 21 }, (_, n) => {
    const value = job(), id = '00000000-0000-4000-8000-' + String(200 - n).padStart(12, '0');
    return { ...value, id, vehicle_detail: { ...value.vehicle_detail, job_id: id } };
  });
  for (const response of [
    [...rows.slice(0, 20), { ...rows[20], business_id: actor }],
    [...rows, rows[20]], [rows[0], rows[0]], [rows[1], rows[0]],
    [...rows.slice(0, 20), { ...rows[20], status: 'blocked' }],
  ]) {
    await assert.rejects(setup(table => table === 'jobs' ? response : undefined).reader.list(actor, business, null, undefined, row.status), { code: 'INVALID_DATA' });
  }
  const cursor = { id: rows[0].id, created_at: rows[0].created_at };
  await assert.rejects(setup(table => table === 'jobs' ? [rows[0]] : undefined).reader.list(actor, business, cursor), { code: 'INVALID_DATA' });
});

test('list walks 41 rows without repetition and preserves microseconds at page boundaries', async () => {
  const rows = Array.from({ length: 41 }, (_, n) => {
    const value = job(), id = '00000000-0000-4000-8000-' + String(n + 1).padStart(12, '0');
    return { ...value, id, created_at: `2026-10-06T12:00:00.${String(100 - n).padStart(6, '0')}+00:00`,
      vehicle_detail: { ...value.vehicle_detail, job_id: id } };
  });
  const { reader, calls } = setup((table, query) => {
    if (table !== 'jobs') return undefined;
    const start = query.after ? rows.findIndex(r => r.id === query.after!.id) + 1 : 0;
    return rows.slice(start, start + 21);
  });
  const first = await reader.list(actor, business);
  const second = await reader.list(actor, business, first.next_cursor);
  const third = await reader.list(actor, business, second.next_cursor);
  assert.deepEqual([first.items.length, second.items.length, third.items.length], [20, 20, 1]);
  assert.equal(third.next_cursor, null);
  assert.deepEqual([...first.items, ...second.items, ...third.items].map(r => r.job.id), rows.map(r => r.id));
  assert.equal(calls.filter(c => c.table === 'business_members').length, 3);
  const empty = await reader.list(actor, business, { id: rows[40].id, created_at: rows[40].created_at });
  assert.deepEqual(empty, { items: [], next_cursor: null });
});

test('history validates customer and vehicle of the lookahead, not only visible rows', async () => {
  const rows = Array.from({ length: 21 }, (_, n) => {
    const value = job(), id = '00000000-0000-4000-8000-' + String(200 - n).padStart(12, '0');
    return { ...value, id, vehicle_detail: { ...value.vehicle_detail, job_id: id } };
  });
  const scope = { customerId: rows[0].customer!.id, vehicleId: rows[0].vehicle_detail.vehicle!.id };
  const foreignCustomer = { ...rows[20], customer_id: actor, customer: { ...rows[20].customer, id: actor } };
  const foreignVehicle = { ...rows[20], vehicle_detail: { ...rows[20].vehicle_detail, vehicle_id: actor,
    vehicle: { ...rows[20].vehicle_detail.vehicle, id: actor } } };
  for (const lookahead of [foreignCustomer, foreignVehicle]) {
    await assert.rejects(setup(table => table === 'jobs' ? [...rows.slice(0, 20), lookahead] : undefined)
      .reader.list(actor, business, null, undefined, undefined, scope), { code: 'INVALID_DATA' });
  }
});
test('all six database statuses decode without inventing state transitions', async () => {
  for (const status of ['new', 'in_progress', 'blocked', 'completed', 'delivered', 'cancelled']) {
    const page = await setup(table => table === 'jobs' ? [{ ...job(), status }] : undefined).reader.list(actor, business);
    assert.equal(page.items[0].job.status, status);
  }
});
test('malformed tenant, relationships or status never produce visible partial jobs', async () => {
  for (const value of [{ ...job(), business_id: seed.businesses.find(b => b.id !== business)!.id },
    { ...job(), customer: null }, { ...job(), vehicle_detail: [] }, { ...job(), customer_id: actor },
    { ...job(), status: 'unknown' }]) {
    await assert.rejects(setup(table => table === 'jobs' ? [value] : undefined).reader.list(actor, business), { code: 'INVALID_DATA' });
  }
});
test('detail includes scoped events; missing job and foreign history fail closed', async () => {
  const { reader, calls } = setup();
  const detail = await reader.detail(actor, business, row.id);
  assert.ok(detail.events.length); assert.deepEqual(calls.at(-1)!.query.equals, { business_id: business, job_id: row.id });
  await assert.rejects(setup(table => table === 'jobs' ? [] : undefined).reader.detail(actor, business, row.id), { code: 'NOT_FOUND' });
  await assert.rejects(setup(table => table === 'job_events' ? [{ ...detail.events[0], job_id: actor }] : undefined).reader.detail(actor, business, row.id), { code: 'INVALID_DATA' });
});
test('missing grants/schema and network errors have safe messages, without mock fallback', async () => {
  for (const code of ['42501', 'PGRST205']) {
    const reader = new WorkshopReader({ read: async () => ({ data: null, error: { code } }) });
    await assert.rejects(reader.access(actor), { code: 'SETUP_REQUIRED' });
  }
  const reader = new WorkshopReader({ read: async () => { throw new Error('secret provider detail'); } });
  await assert.rejects(reader.access(actor), { code: 'UNAVAILABLE' });
  assert.ok(!workshopErrorMessage(new Error('secret')).includes('secret'));
});
test('invalid cursor cannot be interpolated into a PostgREST filter', async () => {
  const { reader, calls } = setup();
  await assert.rejects(reader.list(actor, business, { id: actor, created_at: '2026-01-01),business_id.eq.other' }), { code: 'INVALID_DATA' });
  assert.ok(!calls.some(c => c.table === 'jobs'));
});
test('empty list is an actual empty response, not a seed substitution', async () => {
  assert.deepEqual(await setup(table => table === 'jobs' ? [] : undefined).reader.list(actor, business), { items: [], next_cursor: null });
});
test('invalid JWT access errors are not treated as recoverable cached-network errors', async () => {
  const reader = new WorkshopReader({ read: async () => ({ data: null, error: { code: 'PGRST301', status: 401 } }) });
  await assert.rejects(reader.access(actor), { code: 'NO_ACCESS' });
});

test('selectors reauthorize and scope bounded active customer/vehicle records',async()=>{
  const c=seed.customers.find(c=>c.business_id===business&&!c.archived_at)!,v=seed.vehicles.find(v=>v.business_id===business&&!v.archived_at)!;
  const {reader,calls}=setup(table=>table==='customers'?[c]:table==='vehicles'?[v]:undefined);
  assert.equal((await reader.customers(actor,business,' Cliente ')).items[0].id,c.id);
  const q=calls.at(-1)!.query;assert.equal(q.limit,51);assert.deepEqual(q.isNull,['archived_at']);assert.deepEqual(q.search,{columns:['name','phone'],term:'Cliente'});
  assert.equal((await reader.vehicles(actor,business)).items[0].id,v.id);
  await assert.rejects(setup(table=>table==='customers'?[{...c,business_id:actor}]:undefined).reader.customers(actor,business),{code:'INVALID_DATA'});
  await assert.rejects(setup(table=>table==='vehicles'?[{...v,archived_at:'2026-01-01'}]:undefined).reader.vehicles(actor,business),{code:'INVALID_DATA'});
});
test('selectors expose truncation and do not query after revoked membership',async()=>{
  const c=seed.customers.find(c=>c.business_id===business&&!c.archived_at)!;
  const result=await setup(table=>table==='customers'?Array.from({length:51},()=>c):undefined).reader.customers(actor,business);assert.equal(result.items.length,50);assert.equal(result.truncated,true);
  const revoked=setup(table=>table==='business_members'?[]:undefined);await assert.rejects(revoked.reader.vehicles(actor,business),{code:'NO_ACCESS'});assert.ok(!revoked.calls.some(c=>c.table==='vehicles'));
});


test('customer vehicle options constrain client and tenant, rank defaults and reject mixed lists', async () => {
  const v = seed.vehicles.find(v => v.business_id === business && !v.archived_at)!;
  const clientId = v.customer_id!;
  const { reader, calls } = setup(table => table === 'customer_vehicle_options' ? [{ ...v, last_received_at: null }] : undefined);
  const signal = new AbortController().signal;
  assert.equal((await reader.vehicles(actor, business, ' Auto ', signal, clientId)).items[0].id, v.id);
  const call = calls.at(-1)!;
  assert.equal(call.table, 'customer_vehicle_options'); assert.equal(call.signal, signal);
  assert.deepEqual(call.query.equals, { business_id: business, customer_id: clientId });
  assert.deepEqual(call.query.order, [{ column: 'last_received_at', ascending: false, nullsFirst: false }, { column: 'created_at', ascending: true }, { column: 'id', ascending: true }]);
  assert.equal(call.query.limit, 51);
  await assert.rejects(setup(table => table === 'customer_vehicle_options' ? [{ ...v, customer_id: actor, last_received_at: null }] : undefined).reader.vehicles(actor, business, '', undefined, clientId), { code: 'INVALID_DATA' });
});

test('service execution state is distinct, validated, and backward compatible with SQL08 reads',async()=>{
  const normalized=itemRequest({...emptyItem('service'),name:'Aceite'},business,row.id,actor);
  const {operation_key,save_template,...fields}=normalized;
  const item={...fields,id:actor,created_by:actor,created_at:row.created_at};
  for(const state of ['requested','performed']) assert.equal((await setup(table=>table==='job_items'?[{...item,service_status:state}]:undefined).reader.jobItems(actor,business,row.id))[0].service_status,state);
  assert.equal((await setup(table=>table==='job_items'?[item]:undefined).reader.jobItems(actor,business,row.id))[0].service_status,'performed');
  for(const state of [null,'completed',0]) await assert.rejects(setup(table=>table==='job_items'?[{...item,service_status:state}]:undefined).reader.jobItems(actor,business,row.id),{code:'INVALID_DATA'});
});

test('service item version is positive and does not leak into immutable item normalization',async()=>{
 const {operation_key,save_template,...fields}=itemRequest({...emptyItem('service'),name:'Versioned'},business,row.id,actor);
 const item={...fields,id:actor,created_by:actor,created_at:row.created_at,service_status:'performed',item_version:2};
 assert.equal((await setup(t=>t==='job_items'?[item]:undefined).reader.jobItems(actor,business,row.id))[0].item_version,2);
 for(const version of [0,1.5,'2',null])await assert.rejects(setup(t=>t==='job_items'?[{...item,item_version:version}]:undefined).reader.jobItems(actor,business,row.id),{code:'INVALID_DATA'});
});

test('followup read keeps tenant and exact job identity, reauthorization and cancellation signal',async()=>{
 const state={id:row.id,business_id:business,version:row.version,status:row.status,planned_delivery_date:null,delivered_on:null,created_at:row.created_at};
 const {reader,calls}=setup(table=>table==='jobs'?[state]:undefined);const signal=new AbortController().signal;
 const result=await reader.followup(actor,business,row.id,signal);assert.equal(result.job_id,row.id);assert.equal(result.delivered_on,null);
 assert.deepEqual(calls.at(-1)!.query.equals,{id:row.id,business_id:business});assert.equal(calls.at(-1)!.signal,signal);
 assert.ok(calls.some(c=>c.table==='business_members'));
});
test('followup rejects cross-tenant response, wrong id, malformed date and version',async()=>{
 const state={id:row.id,business_id:business,version:row.version,status:row.status,planned_delivery_date:null,delivered_on:null,created_at:row.created_at};
 for(const extra of [{business_id:actor},{id:actor},{version:0},{planned_delivery_date:'2026-02-30'},{delivered_on:'2026-02-30'}]){
  const {reader}=setup(table=>table==='jobs'?[{...state,...extra}]:undefined);
  await assert.rejects(reader.followup(actor,business,row.id),{code:'INVALID_DATA'});
 }
});

test('state filter is sent to database rather than filtering first page',async()=>{
 const {reader,calls}=setup(table=>table==='jobs'?[{...job(),status:'blocked'}]:undefined);await reader.list(actor,business,null,undefined,'blocked');assert.deepEqual(calls.at(-1)!.query.equals,{business_id:business,status:'blocked'});
 await assert.rejects(reader.list(actor,business,null,undefined,'unknown' as never),{code:'INVALID_DATA'});
});

test('state filter rejects mismatched database payload',async()=>{await assert.rejects(setup(table=>table==='jobs'?[{...job(),status:'new'}]:undefined).reader.list(actor,business,null,undefined,'blocked'),{code:'INVALID_DATA'});});
test('client/vehicle history filters at the database and rejects unrelated payloads',async()=>{
 const vehicle=job().vehicle_detail.vehicle!;
 const s=setup();await s.reader.list(actor,business,null,undefined,undefined,{customerId:row.customer_id,vehicleId:vehicle.id});
 const q=s.calls.at(-1)!.query;assert.equal(q.equals?.customer_id,row.customer_id);assert.equal(q.equals?.['vehicle_detail.vehicle_id'],vehicle.id);assert.match(q.select,/job_vehicle_details!inner/);
 await assert.rejects(s.reader.list(actor,business,null,undefined,undefined,{customerId:actor}),{code:'INVALID_DATA'});
 await assert.rejects(s.reader.list(actor,business,null,undefined,undefined,{customerId:row.customer_id,vehicleId:actor}),{code:'INVALID_DATA'});
});
test('customer fiche read rejects foreign identity and tenant, supports missing optional data',async()=>{
 const c=seed.customers.find(i=>i.id===row.customer_id)!;
 assert.equal((await setup(t=>t==='customers'?[c]:undefined).reader.customer(actor,business,c.id)).id,c.id);
 for(const wrong of [{...c,id:actor},{...c,business_id:actor}])await assert.rejects(setup(t=>t==='customers'?[wrong]:undefined).reader.customer(actor,business,c.id),{code:'INVALID_DATA'});
});

test('payment reads reauthorize and use isolated RPC with cancellation; setup is explicit',async()=>{
 const s=setup();await assert.rejects(s.reader.payments(actor,business,row.id),{code:'SETUP_REQUIRED'});
 const profileRows=[profile],memberRows=[{...member,business:seed.businesses.find(b=>b.id===business)}];let payload:unknown,receivedSignal:AbortSignal|undefined;
 const port:WorkshopReadPort={async read(t){return{data:t==='profiles'?profileRows:memberRows,error:null};},async rpc(name,r,signal){assert.equal(name,'read_job_payments');payload=r;receivedSignal=signal;return{data:{business_id:business,job_id:row.id,job_version:1,status:'new',day:'2026-10-05',item_count:0,unpriced_count:0,total_registered_cents:0,paid_cents:0,entries:[]},error:null};}};
 const reader=new WorkshopReader(port),signal=new AbortController().signal;assert.equal((await reader.payments(actor,business,row.id,signal)).item_count,0);assert.deepEqual(payload,{business_id:business,job_id:row.id});assert.equal(receivedSignal,signal);
 port.rpc=async()=>({data:{business_id:actor},error:null});await assert.rejects(reader.payments(actor,business,row.id),{code:'INVALID_DATA'});
 memberRows.length=0;await assert.rejects(reader.payments(actor,business,row.id),{code:'NO_ACCESS'});
});
