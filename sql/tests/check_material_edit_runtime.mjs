// Disposable PostgreSQL only; simulated JWT subject, not Supabase Auth/PostgREST.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const db=new PGlite();let passed=0,seq=900;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const a='00000000-0000-4000-8000-000000000011',b='00000000-0000-4000-8000-000000000012',c='00000000-0000-4000-8000-000000000013',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
const asActor=async(id=a,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const call=async(name,r)=>(await db.query('select public.'+name+'($1::jsonb) as r',[JSON.stringify(r)])).rows[0].r;
const edit=r=>call('edit_job_material',r);
try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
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
    set role postgres;`);
 for(const f of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql','12_inicio_taller.sql','13_pagos_anticipos.sql','15_cambiar_servicio_catalogo.sql'])await db.exec(sql(f));
 const originalRpc=(await db.query("select pg_get_functiondef('public.edit_job_service(jsonb)'::regprocedure) as definition")).rows[0].definition;
 await check('16 installs with limited writer without changing existing RPC/columns/direct privileges',async()=>{
  await db.exec(sql('16_editar_insumos.sql'));
  assert.equal((await db.query("select pg_get_functiondef('public.edit_job_service(jsonb)'::regprocedure) as definition")).rows[0].definition,originalRpc);
  const boundary=(await db.query("select has_function_privilege('authenticated','public.edit_job_material(jsonb)','EXECUTE') as auth,has_function_privilege('anon','public.edit_job_material(jsonb)','EXECUTE') as anon,has_any_column_privilege('authenticated','public.job_items','UPDATE') as direct,has_schema_privilege('work_tracking_material_editor','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_material_editor','SET') as delegated")).rows[0];
  assert.deepEqual(boundary,{auth:true,anon:false,direct:false,managed:false,delegated:false});
 });
 await db.exec(`reset role;insert into auth.users values ('${a}'),('${b}'),('${c}');insert into public.profiles(id,name) values ('${a}','Owner'),('${b}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${a}','owner'),('${biz}','${b}','operator'),('${biz2}','${c}','owner');`);
 await asActor();const receive=()=>call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Noise'});
 const job=(await receive()).data.job_id;
 const service=(await call('add_job_item',{business_id:biz,job_id:job,operation_key:op(),kind:'service',name:'Labor',quantity_milli:1000,unit:'servicio',unit_price_cents:1000,save_template:false})).data.item_id;
 const addRequest={business_id:biz,job_id:job,operation_key:op(),kind:'material',name:'Oil',description:'Original description',note:'Keep container',quantity_milli:1000,unit:'litro',unit_price_cents:101,purchase_cost_cents:50000,supplied_by:'workshop',material_status:'pending',save_template:false};
 const added=await call('add_job_item',addRequest),item=added.data.item_id;
 const row=async()=> (await db.query("select to_jsonb(i) as item from public.job_items i where id=$1",[item])).rows[0].item;
 const keys=['name','description','note','quantity_milli','unit','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'];
 const request=async(extra={})=>{const r=await row();return {business_id:biz,job_id:job,item_id:item,operation_key:op(),expected_item_version:r.item_version,...Object.fromEntries(keys.map(k=>[k,r[k]])),...extra};};
 const stats=async()=>{await db.exec('reset role');const result=(await db.query(`select (select version from public.jobs where id=$1) as version,(select count(*)::int from public.job_events where job_id=$1) as events,(select count(*)::int from private.material_edit_receipts) as receipts,(select count(*)::int from public.job_items where job_id=$1) as items`,[job])).rows[0];await asActor();return result;};
 let first,result;
 await check('owner edits same material snapshot with audit, exact fraction/cost/warranty; payment ledger stays unchanged',async()=>{
  const today=(await db.query("select to_char(now() at time zone 'America/Mazatlan','YYYY-MM-DD') as d")).rows[0].d;
  await call('write_job_payment',{business_id:biz,job_id:job,operation_key:op(),action:'record',amount_cents:500,paid_on:today,method:'cash',note:null});
  const before=await row();first=await request({name:'Oil changed',quantity_milli:500,material_status:'used',supplied_by:'customer',store_name:'Store',purchased_on:'2026-10-01',warranty_months:6,warranty_coverage:'Defect',warranty_exclusions:'Misuse'});result=await edit(first);
  const after=await row();assert.equal(after.id,item);assert.equal(after.created_by,before.created_by);assert.equal(after.created_at,before.created_at);assert.equal(after.item_version,2);assert.equal(after.quantity_milli,500);assert.equal(after.material_status,'used');assert.equal(after.service_status,null);assert.equal(after.service_template_id,null);assert.equal(after.purchased_on,'2026-10-01');assert.equal(after.note,'Keep container');
  assert.equal(result.data.snapshot.purchase_cost_cents,50000);
  const totals=await call('read_job_payments',{business_id:biz,job_id:job});assert.equal(totals.total_registered_cents,1051);assert.equal(totals.paid_cents,500);assert.equal(totals.entries.length,1);
  const event=(await db.query("select data from public.job_events where job_id=$1 and data->>'action'='material_updated'",[job])).rows[0].data;assert.equal(event.before.quantity_milli,1000);assert.equal(event.after.quantity_milli,500);assert.equal(event.after.purchased_on,'2026-10-01');
 });
 await check('confirmed replay does not write again; normalized no-op and cost-only edit never duplicate or affect client total',async()=>{
  const before=await stats();const replay=await edit(first);assert.equal(replay.replayed,true);assert.deepEqual(replay.data,result.data);assert.deepEqual(await stats(),before);
  const same=await edit(await request({name:' Oil changed ',description:' Original description '}));assert.equal(same.data.changed,false);assert.equal((await row()).item_version,2);
  await edit(await request({purchase_cost_cents:0}));assert.equal((await call('read_job_payments',{business_id:biz,job_id:job})).total_registered_cents,1051);
  assert.deepEqual((await call('add_job_item',addRequest)).data,added.data);
 });
 await check('operator can correct status and origin, unknown versus zero; other line changes do not cause false conflicts',async()=>{
  const r=await request({material_status:'acquired',unit_price_cents:null});
  await call('edit_job_service',{business_id:biz,job_id:job,item_id:service,operation_key:op(),expected_item_version:1,name:'Labor edited',unit_price_cents:1000,service_status:'performed'});
  await asActor(b);await edit(r);let sum=await call('read_job_payments',{business_id:biz,job_id:job});assert.equal(sum.unpriced_count,1);
  await edit(await request({material_status:'pending',unit_price_cents:0,supplied_by:'workshop'}));sum=await call('read_job_payments',{business_id:biz,job_id:job});assert.equal(sum.unpriced_count,0);assert.equal(sum.total_registered_cents,1000);assert.equal(sum.paid_cents,500);
  await asActor();
 });
 await check('bad fields, stale version, service target, malformed dates and changed key fail atomically',async()=>{
  const before=await row();const r=await request();
  for(const bad of [{...r,quantity_milli:0},{...r,quantity_milli:1.5},{...r,quantity_milli:1000001},{...r,unit:''},{...r,unit_price_cents:-1},{...r,purchase_cost_cents:1.5},{...r,purchased_on:'2026-02-30'},{...r,purchased_on:'0000-01-01'},{...r,warranty_months:121},{...r,material_status:'installed'},{...r,supplied_by:null},{...r,service_template_id:service},{...r,expected_item_version:1},{...r,item_id:service},{...first,name:'Changed'}])await assert.rejects(edit(bad));
  assert.deepEqual(await row(),before);
 });
 await check('tenant/actor/role boundaries, profile absence and revocation prevent mutation and replay',async()=>{
  const r=await request();await assert.rejects(edit({...r,business_id:biz2}),/ACCESS_DENIED/);await asActor(c);await assert.rejects(edit({...r,business_id:biz2}),/ACCESS_DENIED/);await asActor();
  for(const q of ['update public.job_items set quantity_milli=2000','delete from public.job_items','select * from private.material_edit_receipts'])await assert.rejects(db.exec(q));
  await asActor(null,'anon');await assert.rejects(edit(r));await asActor(null);await assert.rejects(edit(r),/AUTH_REQUIRED/);
  await db.exec(`reset role;update public.business_members set is_active=false where user_id='${a}'`);await asActor();await assert.rejects(edit(first),/ACCESS_DENIED/);
  await db.exec(`reset role;update public.business_members set is_active=true where user_id='${a}'`);await asActor();
 });
 await check('terminal jobs block fresh edits, but confirmed replay returns original result',async()=>{
  for(const state of ['delivered','cancelled']){await db.exec('reset role');await db.query('update public.jobs set status=$1 where id=$2',[state,job]);await asActor();await assert.rejects(edit(await request({material_status:'used'})),/JOB_CLOSED/);assert.deepEqual((await edit(first)).data,result.data);}
  await db.exec("reset role;update public.jobs set status='new'");await asActor();
 });
 await check('event failure rolls back version/snapshot/receipt and retry succeeds; reinstall preserves data',async()=>{
  await db.exec(`reset role;create function public.fixture_fail_material_edit() returns trigger language plpgsql as $$begin raise exception 'fixture failure';end;$$;create trigger fixture_fail_material_edit before insert on public.job_events for each row execute function public.fixture_fail_material_edit();`);await asActor();
  const before=await row(),countBefore=await stats(),failed=await request({name:'New name'});await assert.rejects(edit(failed),/fixture failure/);assert.deepEqual(await row(),before);assert.deepEqual(await stats(),countBefore);
  await db.exec('reset role;drop trigger fixture_fail_material_edit on public.job_events;drop function public.fixture_fail_material_edit();');await asActor();await edit(failed);
  await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('16_editar_insumos.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.deepEqual((await edit(first)).data,result.data);
 });
 await check('history cap rejects effective changes but no-op remains safe',async()=>{
  await db.exec('reset role');const count=(await db.query('select count(*)::int as n from public.job_events where job_id=$1',[job])).rows[0].n;
  await db.query("insert into public.job_events(business_id,job_id,event_type,actor_user_id,job_version,data) select $1,$2,'job_details_updated',$3,(select coalesce(max(job_version),0) from public.job_events where job_id=$2)+n,'{}'::jsonb from generate_series(1,$4) as n",[biz,job,a,600-count]);await db.query('update public.jobs set version=(select max(job_version) from public.job_events where job_id=$1) where id=$1',[job]);await asActor();
  await assert.rejects(edit(await request({note:'New'})),/LIMIT_REACHED/);assert.equal((await edit(await request())).data.changed,false);
 });
 console.log(`Passed ${passed} material edit runtime checks`);
}catch(error){console.error(error.message);process.exitCode=1;}finally{await db.close();}
