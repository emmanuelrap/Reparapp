import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { createWorkshopReadPort, searchFilter } from './supabase-workshop-port';
test('search values quote punctuation and escape LIKE wildcards, never columns',()=>{
  assert.equal(searchFilter(['name','phone'],'José'), 'name.ilike."%José%",phone.ilike."%José%"');
  const value=searchFilter(['name'],'x",businessid.eq.other');
  assert.ok(value.startsWith('name.ilike."%x\\",businessid.eq.other%"'));
  assert.ok(searchFilter(['name'],'%_\\').includes('\\\\%\\\\_\\\\\\\\'));
  assert.throws(()=>searchFilter(['id.eq.other'],'x'));
});
test('SDK retains business equality, active filter, order and limit alongside search',async()=>{
  let url='';const client=createClient('https://example.invalid','public-test-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input)=>{url=String(input);return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});}}});
  await createWorkshopReadPort(client).read('customers',{select:'id,name',equals:{business_id:'00000000-0000-4000-8000-000000000001'},isNull:['archived_at'],search:{columns:['name','phone'],term:'a,b'},order:[{column:'name',ascending:true}],limit:51});
  const query=new URL(url).searchParams;assert.equal(query.get('business_id'),'eq.00000000-0000-4000-8000-000000000001');assert.equal(query.get('archived_at'),'is.null');assert.equal(query.get('limit'),'51');assert.equal(query.get('or'),'(name.ilike."%a,b%",phone.ilike."%a,b%")');
});


test('SDK preserves client scope and NULLS LAST for the default vehicle ranking', async () => {
  let url = '';
  const client = createClient('https://example.invalid', 'public-test-key', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async input => {
    url = String(input); return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
  } } });
  await createWorkshopReadPort(client).read('customer_vehicle_options', { select: 'id,customer_id,last_received_at', equals: { business_id: 'business', customer_id: 'client' },
    order: [{ column: 'last_received_at', ascending: false, nullsFirst: false }, { column: 'created_at', ascending: true }, { column: 'id', ascending: true }], limit: 51 });
  const query = new URL(url).searchParams;
  assert.equal(query.get('customer_id'), 'eq.client'); assert.equal(query.get('business_id'), 'eq.business');
  assert.equal(query.get('order'), 'last_received_at.desc.nullslast,created_at.asc,id.asc');
});

test('home RPC wraps request and bridges cancellation without changing Auth',async()=>{
 let body:unknown,url='',signal:AbortSignal|null|undefined;
 const client=createClient('https://example.invalid','public-test-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,init)=>{url=String(input);body=JSON.parse(String(init?.body));signal=init?.signal;return new Response('{}',{status:200,headers:{'Content-Type':'application/json'}});}}});
 const controller=new AbortController();
 const request={business_id:'00000000-0000-4000-8000-000000000001',cursor:null};
 await createWorkshopReadPort(client).rpc!('read_workshop_home',request,controller.signal);
 assert.ok(url.endsWith('/rpc/read_workshop_home'));assert.deepEqual(body,{p_request:request});assert.equal(signal?.aborted,false);
 controller.abort();assert.equal(signal?.aborted,false);
 url='';await assert.rejects(createWorkshopReadPort(client).rpc!('read_workshop_home',request,controller.signal));assert.equal(url,'');
});
