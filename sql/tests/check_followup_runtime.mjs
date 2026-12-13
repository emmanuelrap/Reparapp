import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js', import.meta.url));
const db=new PGlite();let passed=0;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const sql=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000011', other='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
let sequence=200;const op=()=>`00000000-0000-4000-8000-${String(++sequence).padStart(12,'0')}`;
const asActor=async(id=actor,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const call=async(request)=>(await db.query('select public.update_job_followup($1::jsonb) as r',[JSON.stringify(request)])).rows[0].r;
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
 for(const file of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql'])await db.exec(sql(file));
 await check('11 installs as non-superuser postgres with limited owner',async()=>{await db.exec(sql('11_seguimiento_trabajos.sql'));});
 await db.exec(`reset role;insert into auth.users values ('${actor}'),('${other}');insert into public.profiles(id,name) values ('${actor}','Owner'),('${other}','Other');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${actor}','owner'),('${biz2}','${other}','owner');`);
 await asActor();const received=(await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify({business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Noise',requested_services:[{name:'Oil',warranty_months:3,warranty_coverage:'Labor',warranty_exclusions:'Misuse'}]})])).rows[0].r.data;
 const job=received.job_id;let version=1;
 const today=(await db.query("select to_char(now() at time zone 'America/Mazatlan','YYYY-MM-DD') as d")).rows[0].d;
 const tomorrow=(await db.query("select to_char((now() at time zone 'America/Mazatlan')::date+1,'YYYY-MM-DD') as d")).rows[0].d;
 const request=(action,fields={})=>({business_id:biz,job_id:job,operation_key:op(),expected_job_version:version,action,...fields});
 const stats=async()=>{await db.exec('reset role');const row=(await db.query('select (select count(*)::int from public.job_events) as events,(select count(*)::int from private.followup_receipts) as receipts,(select version from public.jobs where id=$1) as version',[job])).rows[0];await asActor();return row;};
 let estimate,estimated;
 await check('estimate persists history and no-op has no new event/version',async()=>{
  estimate=request('set_estimate',{planned_delivery_date:today});estimated=await call(estimate);assert.equal(estimated.data.changed,true);version++;assert.equal(estimated.data.job_version,version);
  const before=await stats();const noop=await call(request('set_estimate',{planned_delivery_date:today}));assert.equal(noop.data.changed,false);assert.equal(noop.data.job_version,version);const after=await stats();assert.equal(after.events,before.events);
 });
 await check('clearing estimate and authorized replay retain original immutable receipt',async()=>{
  const clear=await call(request('set_estimate',{planned_delivery_date:null}));version++;assert.equal(clear.data.planned_delivery_date,null);
  const before=await stats();const replay=await call(estimate);assert.equal(replay.replayed,true);assert.deepEqual(replay.data,estimated.data);assert.deepEqual(await stats(),before);
 });
 await check('version, key payload, date and unknown input failures do not leave receipts/events',async()=>{
  const before=await stats();for(const r of [{...request('set_estimate',{planned_delivery_date:today}),expected_job_version:1},{...estimate,planned_delivery_date:tomorrow},request('set_estimate',{planned_delivery_date:'2026-02-30'}),{...request('set_estimate',{planned_delivery_date:today}),actor_id:other}])await assert.rejects(call(r));assert.deepEqual(await stats(),before);
 });
 await check('matrix, required reason, reopening and termination are distinct from delivery',async()=>{
  await assert.rejects(call(request('change_status',{status:'completed'})),/INVALID_TRANSITION/);
  await assert.rejects(call(request('change_status',{status:'blocked'})),/VALIDATION_ERROR/);
  for(const [state,reason] of [['blocked','Missing part'],['in_progress',null],['completed',null],['in_progress','More work'],['completed',null]]){
   const result=await call(request('change_status',{status:state,reason}));version++;assert.equal(result.data.job_version,version);assert.equal(result.data.delivered_on,null);
  }
 });
 let delivery,delivered;
 await check('delivery requires a real date; replay never resets date/version or opens terminal work',async()=>{
  await assert.rejects(call(request('change_status',{status:'delivered'})),/VALIDATION_ERROR/);
  await assert.rejects(call(request('change_status',{status:'delivered',delivered_on:tomorrow})),/VALIDATION_ERROR/);
  delivery=request('change_status',{status:'delivered',delivered_on:today});delivered=await call(delivery);version++;assert.equal(delivered.data.delivered_on,today);
  const before=await stats();assert.deepEqual((await call(delivery)).data,delivered.data);assert.deepEqual(await stats(),before);
  await assert.rejects(call(request('change_status',{status:'in_progress'})),/INVALID_TRANSITION/);
  await assert.rejects(call(request('set_estimate',{planned_delivery_date:null})),/JOB_CLOSED/);
 });
 await check('delivery leaves service execution and warranty snapshots untouched, history includes before and after',async()=>{
  const item=(await db.query("select service_status,warranty_months,warranty_coverage,warranty_exclusions from public.job_items where job_id=$1",[job])).rows[0];
  assert.deepEqual(item,{service_status:'requested',warranty_months:3,warranty_coverage:'Labor',warranty_exclusions:'Misuse'});
  const event=(await db.query("select data,actor_user_id,job_version from public.job_events where job_id=$1 order by job_version desc limit 1",[job])).rows[0];
  assert.equal(event.data.action,'status_changed');assert.equal(event.data.before.status,'completed');assert.equal(event.data.after.status,'delivered');assert.equal(event.data.after.delivered_on,today);assert.equal(event.actor_user_id,actor);assert.equal(event.job_version,version);
 });
 await check('cross-tenant, revoked membership, anonymous, direct update and receipt reads are denied',async()=>{
  await asActor(other);await assert.rejects(call(delivery),/ACCESS_DENIED/);
  await asActor(null,'anon');await assert.rejects(call(delivery));
  await asActor();await assert.rejects(db.exec(`update public.jobs set status='new'`));await assert.rejects(db.exec('select * from private.followup_receipts'));
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}'`);await asActor();await assert.rejects(call(delivery),/ACCESS_DENIED/);
  await db.exec(`reset role;update public.business_members set is_active=true where business_id='${biz}'`);await asActor();
 });
 await check('event insert failure rolls entire transaction back including status and receipt',async()=>{
  await db.exec(`reset role;update public.jobs set status='in_progress',delivered_on=null where id='${job}';create function public.fixture_fail_followup() returns trigger language plpgsql as $$begin raise exception 'fixture event failure';end;$$;create trigger fixture_fail_followup before insert on public.job_events for each row execute function public.fixture_fail_followup();`);await asActor();const before=await stats();
  await assert.rejects(call(request('change_status',{status:'completed'})),/fixture event failure/);assert.deepEqual(await stats(),before);
  await db.exec('reset role;drop trigger fixture_fail_followup on public.job_events;drop function public.fixture_fail_followup();');await asActor();
 });
 await check('reinstall is refused atomically and prior receipt remains valid',async()=>{
  await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('11_seguimiento_trabajos.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.deepEqual((await call(delivery)).data,delivered.data);
 });
 console.log(`Passed ${passed} followup runtime checks`);
}finally{await db.close();}
