import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Disposable in-memory PostgreSQL. Auth is a fixture, not the Supabase Auth service.
const { PGlite } = await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js', import.meta.url));
const db = new PGlite();
const sql = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8');
const a='00000000-0000-4000-8000-000000000011', b='00000000-0000-4000-8000-000000000012';
const ba='00000000-0000-4000-8000-000000000001', bb='00000000-0000-4000-8000-000000000002';
let passed=0;
const check = async (name, fn) => { await fn(); passed++; console.log('PASS '+name); };
const actor = async (id, role='authenticated') => { await db.exec('reset role; set role '+role); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']); };
const counts = async () => { await db.exec('reset role'); return (await db.query(`select (select count(*) from public.customers)::int as customers,
  (select count(*) from public.vehicles)::int as vehicles,(select count(*) from public.jobs)::int as jobs,
  (select count(*) from public.job_vehicle_details)::int as links,(select count(*) from public.job_events)::int as events,
  (select count(*) from private.operation_receipts)::int as receipts`)).rows[0]; };
const receive = async r => (await db.query('select public.receive_job($1::jsonb) as result',[JSON.stringify(r)])).rows[0].result;
const request={business_id:ba,operation_key:'00000000-0000-4000-8000-000000000101',customer:{mode:'new',name:' Cliente '},vehicle:{mode:'new',description:' Auto '},intake_reason:' Ruido '};
try {
  const bootstrap = `create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema public,auth to authenticated,anon,service_role; grant execute on function auth.uid() to public;
    -- Keep the PGlite bootstrap superuser separate from the simulated SQL Editor role.
    create role fixture_admin superuser; set session authorization fixture_admin;
    alter role postgres rename to fixture_bootstrap;
    create role postgres nologin nosuperuser createrole createdb nobypassrls;
    grant usage,create on schema public to postgres with grant option;
    -- Managed auth: installer can use but cannot delegate schema privileges.
    alter schema auth owner to fixture_bootstrap;
    grant usage on schema auth to postgres;
    alter table auth.users owner to postgres; alter function auth.uid() owner to postgres;
    do $$begin execute format('grant create on database %I to postgres',current_database());end;$$;
    set role postgres;`;
  await check('old grant order fails without superuser and rolls back reception objects',async()=>{
    const legacy = new PGlite();
    try {
      await legacy.exec(bootstrap);
      for (const file of ['00_base_unificada.sql','04_lectura_protegida.sql']) await legacy.exec(sql(file));
      const fixed=sql('05_recepcion_transaccional.sql');
      const broken=fixed.replace('grant execute on function public.receive_job(jsonb) to authenticated;\n','')
        .replace('revoke work_tracking_receiver from postgres;', 'revoke work_tracking_receiver from postgres;\ngrant execute on function public.receive_job(jsonb) to authenticated;');
      await assert.rejects(legacy.exec(broken),error=>error.code==='42501' && /permission denied for function receive_job/.test(error.message));
      await legacy.exec('rollback');
      const state=(await legacy.query("select to_regprocedure('public.receive_job(jsonb)') as rpc, exists(select 1 from pg_roles where rolname='work_tracking_receiver') as role_exists")).rows[0];
      assert.deepEqual(state,{rpc:null,role_exists:false});
      await legacy.exec(fixed);
    } finally { await legacy.close(); }
  });
  await check('06 preserves existing receipts and replay ids across managed-auth repair',async()=>{
    const saved=new PGlite();
    try {
      await saved.exec(bootstrap);
      for(const file of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql'])await saved.exec(sql(file));
      await saved.exec(`reset role;grant usage on schema auth to work_tracking_receiver;
        insert into auth.users values ('${a}');insert into public.profiles(id,name) values ('${a}','Owner');
        insert into public.businesses(id,name,timezone) values ('${ba}','A','America/Mazatlan');
        insert into public.business_members(business_id,user_id,role) values ('${ba}','${a}','owner');set role authenticated;`);
      await saved.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
      const call=async()=>(await saved.query('select public.receive_job($1::jsonb) as result',[JSON.stringify(request)])).rows[0].result;
      const before=await call();
      await saved.exec('reset role;revoke usage on schema auth from work_tracking_receiver;set role postgres');
      await saved.exec(sql('06_reparar_identidad_recepcion.sql'));
      await saved.exec('reset role;set role authenticated');const after=await call();
      assert.equal(after.replayed,true);assert.deepEqual(after.data,before.data);
      await saved.exec('reset role');
      assert.equal((await saved.query('select count(*)::int as n from public.jobs')).rows[0].n,1);
      await saved.exec('set role postgres');await assert.rejects(saved.exec(sql('06_reparar_identidad_recepcion.sql')),/unmodified reception/);await saved.exec('rollback');
      await saved.exec('reset role;set role authenticated');assert.equal((await call()).replayed,true);
    }finally{await saved.close();}
  });
  await db.exec(bootstrap);
  assert.equal((await db.query("select rolsuper from pg_roles where rolname=current_user")).rows[0].rolsuper,false);
  await check('00 + 04 + 05 install atomically', async () => { for(const file of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql']) await db.exec(sql(file)); });
  await check('managed auth denies delegation; 06 repairs identity without schema grants',async()=>{
    assert.equal((await db.query("select has_schema_privilege('postgres','auth','USAGE WITH GRANT OPTION') as allowed")).rows[0].allowed,false);
    assert.equal((await db.query("select has_schema_privilege('work_tracking_receiver','auth','USAGE') as allowed")).rows[0].allowed,false);
    await actor(a);await assert.rejects(receive(request),e=>e.code==='42501' && /permission denied for schema auth/.test(e.message));
    await db.exec('reset role;set role postgres');await db.exec(sql('06_reparar_identidad_recepcion.sql'));
    assert.equal((await db.query("select has_schema_privilege('work_tracking_receiver','auth','USAGE') as allowed")).rows[0].allowed,false);
  });
  await check('JWT subject helpers match scalar and JSON claims, never metadata',async()=>{
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub','',false)");
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:a,user_metadata:{sub:b}})]);
    assert.equal((await db.query('select private.request_actor_id() as id')).rows[0].id,a);
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({user_metadata:{sub:b}})]);
    assert.equal((await db.query('select private.request_actor_id() as id')).rows[0].id,null);
    await db.query("select set_config('request.jwt.claims','',false)");
  });
  await db.exec(`insert into auth.users values ('${a}'),('${b}'); insert into public.profiles(id,name) values ('${a}','Owner'),('${b}','Operator');
    insert into public.businesses(id,name,timezone) values ('${ba}','A','America/Mazatlan'),('${bb}','B','America/Mazatlan');
    insert into public.business_members(business_id,user_id,role) values ('${ba}','${a}','owner'),('${ba}','${b}','operator');`);
  let first;
  await check('minimum receive creates all six effects',async()=>{
    await actor(a); first=await receive(request); assert.equal(first.replayed,false); assert.equal(first.data.status,'new');
    assert.deepEqual(await counts(),{customers:1,vehicles:1,jobs:1,links:1,events:1,receipts:1});
  });
  await check('normalized replay returns original ids without extra effects',async()=>{
    await actor(a); const result=await receive({...request,customer:{mode:'new',name:'Cliente',phone:''},vehicle:{mode:'new',description:'Auto'},intake_reason:'Ruido',internal_note:null});
    assert.equal(result.replayed,true); assert.deepEqual(result.data,first.data); assert.equal((await counts()).jobs,1);
  });
  await check('changed payload same key conflicts',async()=>{await actor(a); await assert.rejects(receive({...request,intake_reason:'Otro'}),/IDEMPOTENCY_CONFLICT/);assert.equal((await counts()).jobs,1);});
  await check('unknown fields and invalid typed input fail before writes',async()=>{
    const before=await counts();
    for(const change of [{actor_user_id:a},{customer:{mode:'existing',id:first.data.customer_id,name:'Override'}},{estimated_duration_minutes:1.5},{planned_delivery_date:'2026-02-30'},{vehicle:{mode:'new',description:' '}},{customer:{mode:'new',name:123}}]) {
      await actor(a); await assert.rejects(receive({...request,...change}),/VALIDATION_ERROR/);
    }
    assert.deepEqual(await counts(),before);
  });
  await check('Unicode trim and emoji code-point lengths match contract',async()=>{
    await actor(a);const r=await receive({...request,operation_key:'00000000-0000-4000-8000-000000000102',customer:{mode:'new',name:'\uFEFF'+ '😀'.repeat(200)+'\u00a0'}});assert.equal(r.ok,true);
    await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000103',customer:{mode:'new',name:'😀'.repeat(201)}}),/VALIDATION_ERROR/);
  });
  await check('foreign or missing vehicle rolls back newly created customer and receipt',async()=>{
    const before=await counts(); await actor(a);await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000104',vehicle:{mode:'existing',id:'00000000-0000-4000-8000-000000000999'}}),/REFERENCE_UNAVAILABLE/);
    assert.deepEqual(await counts(),before);
  });
  await check('operator can receive with existing references; fiches unchanged',async()=>{
    await actor(b);const r=await receive({...request,operation_key:'00000000-0000-4000-8000-000000000105',customer:{mode:'existing',id:first.data.customer_id},vehicle:{mode:'existing',id:first.data.vehicle_id}});assert.equal(r.ok,true);
    const c=await counts();assert.equal(c.customers,2);assert.equal(c.vehicles,2);assert.equal(c.jobs,3);
  });
  await check('cross-workshop RPC and direct RLS reads are denied',async()=>{
    await actor(a);await assert.rejects(receive({...request,business_id:bb}),/ACCESS_DENIED/);
    assert.equal((await db.query('select * from public.businesses where id=$1',[bb])).rows.length,0);
  });
  await check('clients cannot insert tables or read receipts; anon cannot call RPC',async()=>{
    await actor(a);await assert.rejects(db.exec(`insert into public.jobs(business_id,customer_id,intake_reason,created_by,updated_by) values ('${ba}','${first.data.customer_id}','No','${a}','${a}')`),/permission denied/);
    await assert.rejects(db.exec('select * from private.operation_receipts'),/permission denied/);
    await actor(null,'anon');await assert.rejects(receive(request),/permission denied/);
  });
  await check('revocation denies replay; reactivation restores same receipt',async()=>{
    await db.exec(`reset role;update public.business_members set is_active=false where user_id='${a}'`);
    await actor(a);await assert.rejects(receive(request),/ACCESS_DENIED/);
    await db.exec(`reset role;update public.business_members set is_active=true where user_id='${a}'`);
    await actor(a);assert.deepEqual((await receive(request)).data,first.data);
  });
  await check('archived reference blocks new intention but allows authorized recovery of prior receipt',async()=>{
    await db.exec(`reset role;update public.vehicles set archived_at=now() where id='${first.data.vehicle_id}'`);
    await actor(a);assert.equal((await receive(request)).replayed,true);
    await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000106',vehicle:{mode:'existing',id:first.data.vehicle_id}}),/REFERENCE_UNAVAILABLE/);
  });
  await check('event failure rolls back all effects; same intention succeeds after recovery',async()=>{
    const before=await counts();
    await db.exec(`create function private.test_event_failure() returns trigger language plpgsql as $$begin raise exception 'Injected validation failure'; end;$$;
      create trigger test_event_failure before insert on public.job_events for each row execute function private.test_event_failure();`);
    const r={...request,operation_key:'00000000-0000-4000-8000-000000000107'};
    await actor(a);await assert.rejects(receive(r),/Injected validation failure/);assert.deepEqual(await counts(),before);
    await db.exec('drop trigger test_event_failure on public.job_events;drop function private.test_event_failure()');
    await actor(a);assert.equal((await receive(r)).replayed,false);
  });
  await check('foreign active vehicle is indistinguishable from missing, with complete rollback',async()=>{
    await db.exec(`reset role;insert into public.vehicles(id,business_id,description,created_by,updated_by) values ('00000000-0000-4000-8000-000000000999','${bb}','Foreign','${a}','${a}')`);
    const before=await counts();await actor(a);
    await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000108',vehicle:{mode:'existing',id:'00000000-0000-4000-8000-000000000999'}}),/REFERENCE_UNAVAILABLE/);
    assert.deepEqual(await counts(),before);
  });
  await check('authenticated role without identity is not authorized',async()=>{
    await actor(null);await assert.rejects(receive(request),/AUTH_REQUIRED/);
  });
  await check('reapplying 05 refuses replacement and leaves installed behavior intact',async()=>{
    await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('05_recepcion_transaccional.sql')),/already exist/);await db.exec('rollback');
    await actor(a);assert.equal((await receive(request)).replayed,true);
  });
  await check('definer has no login/bypass/direct updates, and helpers are private',async()=>{
    await db.exec('reset role');const role=(await db.query("select rolcanlogin,rolbypassrls,rolsuper from pg_roles where rolname='work_tracking_receiver'")).rows[0];
    assert.deepEqual(role,{rolcanlogin:false,rolbypassrls:false,rolsuper:false});
    assert.equal((await db.query("select has_table_privilege('work_tracking_receiver','public.jobs','UPDATE') as allowed")).rows[0].allowed,false);
    await actor(a);await assert.rejects(db.exec("select private.receive_normalize('{}'::jsonb)"),/permission denied/);
  });
  await check('07 links unambiguous history and preserves receipts and historical job ids',async()=>{
    await db.exec('reset role');
    const other=(await db.query('select id from public.customers where business_id=$1 and id<>$2 limit 1',[ba,first.data.customer_id])).rows[0].id;
    await db.exec(`insert into public.vehicles(id,business_id,description,created_by,updated_by) values
      ('00000000-0000-4000-8000-000000000401','${ba}','No history','${a}','${a}'),
      ('00000000-0000-4000-8000-000000000402','${ba}','Ambiguous history','${a}','${a}');
      insert into public.jobs(id,business_id,customer_id,intake_reason,created_by,updated_by) values
      ('00000000-0000-4000-8000-000000000403','${ba}','${first.data.customer_id}','One','${a}','${a}'),
      ('00000000-0000-4000-8000-000000000404','${ba}','${other}','Two','${a}','${a}');
      insert into public.job_vehicle_details(business_id,job_id,vehicle_id) values
      ('${ba}','00000000-0000-4000-8000-000000000403','00000000-0000-4000-8000-000000000402'),
      ('${ba}','00000000-0000-4000-8000-000000000404','00000000-0000-4000-8000-000000000402');
      set role postgres;`);
await db.exec(sql('07_vehiculos_por_cliente.sql'));
    const v=(await db.query('select customer_id from public.vehicles where id=$1',[first.data.vehicle_id])).rows[0];
    assert.equal(v.customer_id,first.data.customer_id);
    assert.ok((await db.query("select customer_id from public.vehicles where id in ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000402')")).rows.every(v=>v.customer_id===null));
    await actor(a);const replay=await receive(request);assert.equal(replay.replayed,true);assert.deepEqual(replay.data,first.data);
  });
  let secondCar;
  await check('new vehicle is bound to selected client and an existing-client second car is permitted',async()=>{
    await actor(a);secondCar=await receive({...request,operation_key:'00000000-0000-4000-8000-000000000301',
      customer:{mode:'existing',id:first.data.customer_id},vehicle:{mode:'new',description:'Second car'}});
    await db.exec('reset role');assert.equal((await db.query('select customer_id from public.vehicles where id=$1',[secondCar.data.vehicle_id])).rows[0].customer_id,first.data.customer_id);
  });
  await check('wrong client same workshop and new client with existing vehicle rollback completely',async()=>{
    const before=await counts();await actor(a);
    await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000302',vehicle:{mode:'existing',id:first.data.vehicle_id}}),/REFERENCE_UNAVAILABLE/);
    assert.deepEqual(await counts(),before);
    await db.exec('reset role');const other=(await db.query('select id from public.customers where business_id=$1 and id<>$2 limit 1',[ba,first.data.customer_id])).rows[0].id;
    await actor(a);await assert.rejects(receive({...request,operation_key:'00000000-0000-4000-8000-000000000303',customer:{mode:'existing',id:other},vehicle:{mode:'existing',id:first.data.vehicle_id}}),/REFERENCE_UNAVAILABLE/);
    assert.deepEqual(await counts(),before);
  });
  await check('customer options view is invoker, tenant scoped and ordered by historical last use',async()=>{
    await db.exec('reset role');await db.query("update public.jobs set created_at='2030-01-01T00:00:00Z' where id=$1",[secondCar.data.job_id]);
    await actor(a);const options=(await db.query('select id,customer_id,last_received_at from public.customer_vehicle_options where business_id=$1 and customer_id=$2 and archived_at is null order by last_received_at desc nulls last,created_at,id',[ba,first.data.customer_id])).rows;
    assert.equal(options[0].id,secondCar.data.vehicle_id);assert.ok(options.every(v=>v.customer_id===first.data.customer_id));
    assert.equal((await db.query('select * from public.customer_vehicle_options where business_id=$1',[bb])).rows.length,0);
    await assert.rejects(db.exec('update public.vehicles set customer_id=null'),/permission denied/);
    await actor(a,'anon');await assert.rejects(db.exec('select * from public.customer_vehicle_options'),/permission denied/);
  });
  await check('cross-workshop customer FK is denied and ownership reassignment does not rewrite old jobs/replay',async()=>{
    await db.exec('reset role');
    await db.exec(`insert into public.customers(id,business_id,name,created_by,updated_by) values ('00000000-0000-4000-8000-000000000399','${bb}','Foreign client','${b}','${b}')`);
    await assert.rejects(db.query('update public.vehicles set customer_id=$1 where id=$2',['00000000-0000-4000-8000-000000000399',secondCar.data.vehicle_id]),e=>e.code==='23503');
    const other=(await db.query('select id from public.customers where business_id=$1 and id<>$2 limit 1',[ba,first.data.customer_id])).rows[0].id;
    await db.query('update public.vehicles set customer_id=$1 where id=$2',[other,secondCar.data.vehicle_id]);
    const job=(await db.query('select customer_id from public.jobs where id=$1',[secondCar.data.job_id])).rows[0];assert.equal(job.customer_id,first.data.customer_id);
    await actor(a);const replay=await receive({...request,operation_key:'00000000-0000-4000-8000-000000000301',customer:{mode:'existing',id:first.data.customer_id},vehicle:{mode:'new',description:'Second car'}});
    assert.equal(replay.replayed,true);assert.deepEqual(replay.data,secondCar.data);
  });
  await check('07 refuses reinstallation without destroying relationship or receipts',async()=>{
    await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('07_vehiculos_por_cliente.sql')),/Expected reception/);await db.exec('rollback');
    await actor(a);assert.equal((await receive(request)).replayed,true);
  });
  await check('08 installs with non-superuser and no managed Auth privileges',async()=>{
    await db.exec('reset role;set role postgres');await db.exec(sql('08_servicios_insumos.sql'));
    const r=(await db.query("select has_function_privilege('authenticated','public.add_job_item(jsonb)','EXECUTE') as auth,has_function_privilege('anon','public.add_job_item(jsonb)','EXECUTE') as anon,has_any_column_privilege('authenticated','public.jobs','UPDATE') as direct,has_schema_privilege('work_tracking_items','auth','USAGE') as auth_schema")).rows[0];
    assert.deepEqual(r,{auth:true,anon:false,direct:false,auth_schema:false});
  });
  const add=async r=>(await db.query('select public.add_job_item($1::jsonb) as result',[JSON.stringify(r)])).rows[0].result;
  const service={business_id:ba,job_id:first.data.job_id,operation_key:'00000000-0000-4000-8000-000000000801',kind:'service',name:'Cambio de aceite',quantity_milli:1000,unit:'servicio',unit_price_cents:25000,save_template:true,warranty_months:3,warranty_coverage:'Mano de obra'};
  let itemResult,templateId;
  await check('service, template, job version and event commit; replay is exact and conflicting key rejected',async()=>{
    await actor(a);itemResult=await add(service);assert.equal(itemResult.replayed,false);
    const replay=await add(service);assert.equal(replay.replayed,true);assert.deepEqual(replay.data,itemResult.data);
    await assert.rejects(add({...service,name:'Radiador'}),e=>e.message==='IDEMPOTENCY_CONFLICT');
    const row=(await db.query('select * from public.job_items where id=$1',[itemResult.data.item_id])).rows[0];
    assert.equal(row.unit_price_cents,25000);templateId=row.service_template_id;assert.ok(templateId);
    assert.equal((await db.query('select version from public.jobs where id=$1',[service.job_id])).rows[0].version,itemResult.data.job_version);
    assert.equal((await db.query("select count(*)::int as n from public.job_events where job_id=$1 and data->>'action'='item_added'",[service.job_id])).rows[0].n,1);
  });
  await check('material snapshots, fractional quantity and unknown versus zero price persist separately',async()=>{
    await actor(a);
    const base={...service,kind:'material',save_template:false,name:'Aceite',quantity_milli:4500,unit:'litro',unit_price_cents:9901,purchase_cost_cents:5000,supplied_by:'workshop',material_status:'used',store_name:'Refacciones',purchased_on:'2026-10-05'};
    const r=await add({...base,operation_key:'00000000-0000-4000-8000-000000000802'});
    const row=(await db.query('select * from public.job_items where id=$1',[r.data.item_id])).rows[0];assert.equal(row.quantity_milli,4500);assert.equal(row.purchase_cost_cents,5000);
    for(const [suffix,price] of [['803',null],['804',0]]) await add({...base,operation_key:'00000000-0000-4000-8000-000000000'+suffix,unit_price_cents:price});
    const rows=(await db.query('select unit_price_cents from public.job_items where job_id=$1 order by created_at,id',[service.job_id])).rows;
    assert.ok(rows.some(r=>r.unit_price_cents===null));assert.ok(rows.some(r=>r.unit_price_cents===0));
  });
  await check('operator uses snapshot template but cannot create catalog; invalid payload rollback',async()=>{
    await db.exec('reset role');await db.exec(`update public.business_members set is_active=true where business_id='${ba}' and user_id='${b}'`);
    await actor(b);await assert.rejects(add({...service,operation_key:'00000000-0000-4000-8000-000000000805'}),e=>e.message==='ACCESS_DENIED');
    const r=await add({...service,save_template:false,service_template_id:templateId,operation_key:'00000000-0000-4000-8000-000000000805',name:'Cambio aceite especial',unit_price_cents:40000});
    assert.equal((await db.query('select name from public.service_templates where id=$1',[templateId])).rows[0].name,'Cambio de aceite');
    assert.equal((await db.query('select name from public.job_items where id=$1',[r.data.item_id])).rows[0].name,'Cambio aceite especial');
    await actor(a);await assert.rejects(add({...service,unit_price_cents:1.1,operation_key:'00000000-0000-4000-8000-000000000806'}),e=>e.message==='VALIDATION_ERROR');
    await db.exec('reset role');assert.equal((await db.query("select count(*)::int as n from private.job_item_receipts where operation_key='00000000-0000-4000-8000-000000000806'")).rows[0].n,0);
  });
  await check('new item writes and reads deny foreign business, anonymous and direct SQL',async()=>{
    await actor(a);await assert.rejects(add({...service,business_id:bb,operation_key:'00000000-0000-4000-8000-000000000807'}),e=>e.message==='ACCESS_DENIED');
    await assert.rejects(db.exec('delete from public.job_items'),e=>e.code==='42501');
    await assert.rejects(db.exec('update public.jobs set version=99'),e=>e.code==='42501');
    await db.exec('reset role');await db.exec(`insert into public.service_templates(id,business_id,name,created_by) values ('00000000-0000-4000-8000-000000000888','${bb}','Foreign','${b}')`);
    await actor(a);assert.equal((await db.query('select count(*)::int as n from public.service_templates where business_id=$1',[bb])).rows[0].n,0);
    await assert.rejects(add({...service,save_template:false,service_template_id:'00000000-0000-4000-8000-000000000888',operation_key:'00000000-0000-4000-8000-000000000807'}),e=>e.message==='REFERENCE_UNAVAILABLE');
    await actor(null,'anon');await assert.rejects(add(service),e=>e.code==='42501');await assert.rejects(db.exec('select * from public.job_items'),e=>e.code==='42501');
  });
  await check('closed job rejects new intent but allows confirmed replay; inactive member cannot replay',async()=>{
    await db.exec('reset role');await db.query("update public.jobs set status='delivered' where id=$1",[service.job_id]);
    await actor(a);await assert.rejects(add({...service,operation_key:'00000000-0000-4000-8000-000000000809'}),e=>e.message==='JOB_CLOSED');
    assert.equal((await add(service)).replayed,true);
    await db.exec('reset role');await db.exec(`update public.business_members set is_active=false where business_id='${ba}' and user_id='${a}'`);
    await actor(a);await assert.rejects(add(service),e=>e.message==='ACCESS_DENIED');assert.equal((await db.query('select count(*)::int as n from public.job_items')).rows[0].n,0);
    await db.exec('reset role');await db.exec(`update public.business_members set is_active=true where business_id='${ba}' and user_id='${a}'`);
  });
  await check('item event failure rolls back catalog, line, version and receipt; same intent then succeeds',async()=>{
    await actor(a);const received=await receive({...request,operation_key:'00000000-0000-4000-8000-000000000820'});
    const r={...service,job_id:received.data.job_id,operation_key:'00000000-0000-4000-8000-000000000821'};
    await db.exec('reset role');
    const before=(await db.query('select (select count(*) from public.job_items)::int as items,(select count(*) from public.service_templates)::int as templates,(select count(*) from private.job_item_receipts)::int as receipts')).rows[0];
    await db.exec(`create function public.fixture_item_fail() returns trigger language plpgsql as $$begin if new.data->>'action'='item_added' then raise exception 'fixture event failure';end if;return new;end$$;
      create trigger fixture_item_fail before insert on public.job_events for each row execute function public.fixture_item_fail();`);
    await actor(a);await assert.rejects(add(r),/fixture event failure/);
    await db.exec('reset role');
    assert.deepEqual((await db.query('select (select count(*) from public.job_items)::int as items,(select count(*) from public.service_templates)::int as templates,(select count(*) from private.job_item_receipts)::int as receipts')).rows[0],before);
    assert.equal((await db.query('select version from public.jobs where id=$1',[r.job_id])).rows[0].version,1);
    await db.exec('drop trigger fixture_item_fail on public.job_events;drop function public.fixture_item_fail()');await actor(a);assert.equal((await add(r)).replayed,false);
  });
  await check('items composite FKs prevent cross-business job or template and no-profile member is denied',async()=>{
    await db.exec('reset role');
    await assert.rejects(db.query("insert into public.job_items(business_id,job_id,kind,name,quantity_milli,unit,created_by) values($1,$2,'service','Bad',1000,'servicio',$3)",[bb,service.job_id,b]),e=>e.code==='23503');
    const c='00000000-0000-4000-8000-000000000099';await db.exec(`insert into auth.users values('${c}');insert into public.business_members(business_id,user_id,role) values('${ba}','${c}','operator')`);
    await actor(c);await assert.rejects(add({...service,save_template:false,operation_key:'00000000-0000-4000-8000-000000000822'}),e=>e.message==='ACCESS_DENIED');
  });
  await check('08 repeat is rejected without erasing items',async()=>{
    await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('08_servicios_insumos.sql')),/already exist/);await db.exec('rollback');
    await actor(a);assert.equal((await add(service)).replayed,true);
  });

  await check('09 installs with constrained roles and backfills performed services only',async()=>{
    await db.exec('reset role;set role postgres');await db.exec(sql('09_servicios_en_recepcion.sql'));await db.exec('reset role');
    assert.equal((await db.query("select count(*)::int n from public.job_items where (kind='service' and service_status<>'performed') or (kind='material' and service_status is not null)")).rows[0].n,0);
    assert.equal((await db.query("select pg_has_role('postgres','work_tracking_receiver','SET') m,has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') w")).rows[0].m,false);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.job_items','INSERT,UPDATE,DELETE') w")).rows[0].w,false);
  });
  const receptionServices={...request,operation_key:'00000000-0000-4000-8000-000000000901',requested_services:[{name:'Cambio de aceite',unit_price_cents:0},{name:'Radiador',unit_price_cents:null}]};let requested;
  await check('09 atomically stores requested lines at initial job version with exact replay IDs',async()=>{
    await actor(a);requested=await receive(receptionServices);assert.equal(requested.data.requested_service_ids.length,2);
    assert.deepEqual((await receive(receptionServices)).data,requested.data);
    const lines=(await db.query('select name,service_status,unit_price_cents from public.job_items where job_id=$1 order by name',[requested.data.job_id])).rows;
    assert.equal(lines.length,2);assert.ok(lines.every(l=>l.service_status==='requested'));
    assert.equal(lines[0].unit_price_cents,0);assert.equal(lines[1].unit_price_cents,null);
    assert.equal((await db.query('select version from public.jobs where id=$1',[requested.data.job_id])).rows[0].version,1);
    assert.equal((await db.query('select count(*)::int n from public.job_events where job_id=$1',[requested.data.job_id])).rows[0].n,1);
    await assert.rejects(receive({...receptionServices,requested_services:[{name:'Otro'}]}),e=>e.message==='IDEMPOTENCY_CONFLICT');
  });
  await check('09 preserves old receipts and empty-list legacy hashes; 08 writes remain performed',async()=>{
    await actor(a);assert.equal((await receive(request)).replayed,true);assert.deepEqual((await receive({...request,requested_services:[]})).data,first.data);
    assert.equal((await add(service)).replayed,true);
    const result=await add({...service,job_id:requested.data.job_id,save_template:false,operation_key:'00000000-0000-4000-8000-000000000902'});
    assert.equal((await db.query('select service_status from public.job_items where id=$1',[result.data.item_id])).rows[0].service_status,'performed');
  });
  await check('09 validates catalog tenant, status spoofing, malformed lists and limit before committing',async()=>{
    await actor(a);const bad=[null,{},[{name:'Fake',service_status:'performed'}],Array.from({length:21},()=>({name:'Too many'}))];
    for(const requested_services of bad) await assert.rejects(receive({...receptionServices,operation_key:'00000000-0000-4000-8000-000000000903',requested_services}),e=>e.message==='VALIDATION_ERROR');
    await assert.rejects(receive({...receptionServices,operation_key:'00000000-0000-4000-8000-000000000903',requested_services:[{name:'Foreign',service_template_id:'00000000-0000-4000-8000-000000000888'}]}),e=>e.message==='REFERENCE_UNAVAILABLE');
    await db.exec('reset role');assert.equal((await db.query("select count(*)::int n from private.operation_receipts where operation_key='00000000-0000-4000-8000-000000000903'")).rows[0].n,0);
    await actor(b);const template=(await db.query('select id from public.service_templates where business_id=$1 limit 1',[ba])).rows[0].id;
    const result=await receive({...receptionServices,operation_key:'00000000-0000-4000-8000-000000000904',requested_services:[{name:'Editable snapshot',service_template_id:template,warranty_months:3}]});
    assert.equal((await db.query('select warranty_months from public.job_items where id=$1',[result.data.requested_service_ids[0]])).rows[0].warranty_months,3);
  });
  await check('09 received-event failure rolls back customer, car, job, services and receipt',async()=>{
    await db.exec('reset role');const counts=()=>db.query('select (select count(*) from public.jobs)::int jobs,(select count(*) from public.customers)::int clients,(select count(*) from public.vehicles)::int cars,(select count(*) from public.job_items)::int items,(select count(*) from private.operation_receipts)::int receipts');const before=(await counts()).rows;
    await db.exec("create function public.fixture_receive_fail() returns trigger language plpgsql as $$begin if new.event_type='job_received' then raise exception 'fixture reception failure';end if;return new;end$$;create trigger fixture_receive_fail before insert on public.job_events for each row execute function public.fixture_receive_fail()");
    await actor(a);const r={...receptionServices,operation_key:'00000000-0000-4000-8000-000000000905'};await assert.rejects(receive(r),/fixture reception failure/);
    await db.exec('reset role');assert.deepEqual((await counts()).rows,before);await db.exec('drop trigger fixture_receive_fail on public.job_events;drop function public.fixture_receive_fail()');await actor(a);assert.equal((await receive(r)).replayed,false);
  });
  await check('09 is not reinstallable and leaves confirmed requested receipts intact',async()=>{
    await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('09_servicios_en_recepcion.sql')),/already exist/);await db.exec('rollback');await actor(a);assert.deepEqual((await receive(receptionServices)).data,requested.data);
  });

  await check('10 installs limited service editor without direct updates',async()=>{
    await db.exec('reset role;set role postgres');await db.exec(sql('10_editar_realizar_servicios.sql'));await db.exec('reset role');
    const p=(await db.query("select has_any_column_privilege('authenticated','public.job_items','UPDATE') writes,has_function_privilege('anon','public.edit_job_service(jsonb)','EXECUTE') anon,pg_has_role('postgres','work_tracking_service_editor','SET') member")).rows[0];assert.deepEqual(p,{writes:false,anon:false,member:false});
  });
  const edit=async r=>(await db.query('select public.edit_job_service($1::jsonb) as result',[JSON.stringify(r)])).rows[0].result;
  let editing,edited;
  await check('service edit and requested-to-performed preserve ID, create one history event and replay exactly',async()=>{
    await actor(a);const item=(await db.query('select * from public.job_items where id=$1',[requested.data.requested_service_ids[0]])).rows[0];
    editing={business_id:ba,job_id:requested.data.job_id,item_id:item.id,operation_key:'00000000-0000-4000-8000-000000001001',expected_item_version:1,name:'Aceite realizado',description:'Cambio confirmado',unit_price_cents:25000,warranty_months:3,warranty_coverage:'Mano de obra',service_status:'performed'};
    const before=(await db.query('select count(*)::int n from public.job_items where job_id=$1',[editing.job_id])).rows[0].n;
    edited=await edit(editing);assert.equal(edited.data.item_version,2);assert.equal(edited.data.changed,true);assert.equal(edited.data.item_id,item.id);assert.deepEqual((await edit(editing)).data,edited.data);
    assert.equal((await db.query('select count(*)::int n from public.job_items where job_id=$1',[editing.job_id])).rows[0].n,before);
    const event=(await db.query("select actor_user_id,data from public.job_events where job_id=$1 and data->>'action'='service_updated'",[editing.job_id])).rows;assert.equal(event.length,1);assert.equal(event[0].actor_user_id,a);assert.equal(event[0].data.before.service_status,'requested');assert.equal(event[0].data.after.service_status,'performed');
    await assert.rejects(edit({...editing,name:'Different same key'}),e=>e.message==='IDEMPOTENCY_CONFLICT');
  });
  await check('no-op edit leaves versions/events unchanged; stale edit and reverse transition are rejected',async()=>{
    await actor(a);const noop={...editing,operation_key:'00000000-0000-4000-8000-000000001002',expected_item_version:2};
    const result=await edit(noop);assert.equal(result.data.changed,false);assert.equal(result.data.item_version,2);assert.equal(result.data.job_version,edited.data.job_version);
    await assert.rejects(edit({...editing,operation_key:'00000000-0000-4000-8000-000000001003'}),e=>e.message==='VERSION_CONFLICT');
    await assert.rejects(edit({...noop,operation_key:'00000000-0000-4000-8000-000000001003',service_status:'requested'}),e=>e.message==='INVALID_TRANSITION');
    await db.exec('reset role');assert.equal((await db.query("select count(*)::int n from private.service_edit_receipts where operation_key='00000000-0000-4000-8000-000000001003'")).rows[0].n,0);
  });
  await check('operator edits services but cannot edit materials, foreign tenant or spoof immutable fields',async()=>{
    await actor(b);const r={...editing,operation_key:'00000000-0000-4000-8000-000000001004',expected_item_version:2,name:'Operador edita'};await edit(r);
    await assert.rejects(edit({...r,business_id:bb,operation_key:'00000000-0000-4000-8000-000000001005'}),e=>e.message==='ACCESS_DENIED');
    await assert.rejects(edit({...r,created_by:b}),e=>e.message==='VALIDATION_ERROR');
    const material=(await db.query("select id from public.job_items where kind='material' limit 1")).rows[0];await assert.rejects(edit({...r,item_id:material.id,operation_key:'00000000-0000-4000-8000-000000001005'}),e=>e.message==='REFERENCE_UNAVAILABLE');
    await assert.rejects(db.exec("update public.job_items set name='Direct'"),e=>e.code==='42501');await actor(null,'anon');await assert.rejects(edit(r),e=>e.code==='42501');
  });
  await check('editing another service uses its own version even after job history changes',async()=>{
    await actor(a);const result=await edit({...editing,item_id:requested.data.requested_service_ids[1],operation_key:'00000000-0000-4000-8000-000000001008',expected_item_version:1,name:'Radiador revisado',service_status:'requested'});
    assert.equal(result.data.item_version,2);assert.equal(result.data.changed,true);
    assert.equal((await db.query('select item_version from public.job_items where id=$1',[editing.item_id])).rows[0].item_version,3);
  });
  await check('service edit event failure rolls back snapshot, versions and receipt',async()=>{
    await db.exec('reset role');const itemBefore=(await db.query('select * from public.job_items where id=$1',[editing.item_id])).rows;
    await db.exec("create function public.fixture_edit_fail() returns trigger language plpgsql as $$begin if new.data->>'action'='service_updated' then raise exception 'edit event failure';end if;return new;end$$;create trigger fixture_edit_fail before insert on public.job_events for each row execute function public.fixture_edit_fail()");
    const r={...editing,operation_key:'00000000-0000-4000-8000-000000001006',expected_item_version:3,name:'Must rollback'};
    await actor(a);await assert.rejects(edit(r),/edit event failure/);await db.exec('reset role');assert.deepEqual((await db.query('select * from public.job_items where id=$1',[editing.item_id])).rows,itemBefore);
    assert.equal((await db.query("select count(*)::int n from private.service_edit_receipts where operation_key='00000000-0000-4000-8000-000000001006'")).rows[0].n,0);
    await db.exec('drop trigger fixture_edit_fail on public.job_events;drop function public.fixture_edit_fail()');await actor(a);assert.equal((await edit(r)).data.item_version,4);
  });
  await check('closed service edits reject new intent but allow authorized replay; revoked membership denies replay',async()=>{
    await db.exec('reset role');await db.query("update public.jobs set status='delivered' where id=$1",[editing.job_id]);await actor(a);
    assert.deepEqual((await edit(editing)).data,edited.data);await assert.rejects(edit({...editing,operation_key:'00000000-0000-4000-8000-000000001007',expected_item_version:4}),e=>e.message==='JOB_CLOSED');
    await db.exec('reset role');await db.exec(`update public.business_members set is_active=false where business_id='${ba}' and user_id='${a}'`);await actor(a);await assert.rejects(edit(editing),e=>e.message==='ACCESS_DENIED');await db.exec('reset role');await db.exec(`update public.business_members set is_active=true where business_id='${ba}' and user_id='${a}'`);
  });
  await check('10 repeat rejects without erasing confirmed receipts',async()=>{
    await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('10_editar_realizar_servicios.sql')),/already exists/);await db.exec('rollback');await actor(a);assert.deepEqual((await edit(editing)).data,edited.data);
  });
  console.log(`${passed} local PostgreSQL checks passed. Supabase API, real Auth, Android and concurrency are NOT verified by this harness.`);
} catch (error) { console.error('FAIL '+error.message); process.exitCode=1; } finally { await db.close(); }
