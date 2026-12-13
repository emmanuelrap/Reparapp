import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const db=new PGlite();let passed=0,seq=500;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
const asActor=async(id=actor,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const call=async(r)=>(await db.query('select public.write_job_payment($1::jsonb) as r',[JSON.stringify(r)])).rows[0].r;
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

 for(const f of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql','12_inicio_taller.sql'])await db.exec(sql(f));
 await check('13 installs with limited writer and read invoker',async()=>{await db.exec(sql('13_pagos_anticipos.sql'));const r=(await db.query("select prosecdef from pg_proc where oid='public.read_job_payments(jsonb)'::regprocedure")).rows[0];assert.equal(r.prosecdef,false);});
 await db.exec(`reset role;insert into auth.users values ('${actor}'),('${other}');insert into public.profiles(id,name) values ('${actor}','Owner'),('${other}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${actor}','owner'),('${biz}','${other}','operator');`);
 await asActor();const received=(await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify({business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Noise'})])).rows[0].r.data;
 const job=received.job_id,today=(await db.query("select to_char(now() at time zone 'America/Mazatlan','YYYY-MM-DD') as d")).rows[0].d;
 const read=async(b= biz)=>(await db.query('select public.read_job_payments($1::jsonb) as r',[JSON.stringify({business_id:b,job_id:job})])).rows[0].r;
 const request=(amount=2000)=>({business_id:biz,job_id:job,operation_key:op(),action:'record',amount_cents:amount,paid_on:today,method:'cash',note:null});
 let first,r;
 await check('advance without concepts persists ledger and never changes operational state',async()=>{first=request();r=await call(first);const sum=await read();assert.equal(sum.item_count,0);assert.equal(sum.paid_cents,2000);assert.equal(sum.total_registered_cents,0);assert.equal(sum.status,'new');assert.equal(sum.entries.length,1);assert.equal(r.data.entry.created_by,actor);});
 await check('replay immutable, payload conflict and malformed requests leave no effect',async()=>{const before=await read();assert.deepEqual((await call(first)).data,r.data);for(const bad of [{...first,amount_cents:3000},request(0),{...request(),paid_on:'2026-02-30'},{...request(),paid_on:'9999-12-31'},{...request(),actor_id:other}])await assert.rejects(call(bad));assert.deepEqual(await read(),before);});
 await check('operator may record but not void; owner appends correction once',async()=>{await asActor(other);await call(request(1000));const voidRequest={business_id:biz,job_id:job,operation_key:op(),action:'void',payment_id:r.data.entry.id,reason:'Incorrect amount'};await assert.rejects(call(voidRequest),/ACCESS_DENIED/);await asActor();const v=await call(voidRequest);assert.equal(v.data.entry.kind,'void');assert.equal(v.data.entry.amount_cents,2000);assert.deepEqual((await call(voidRequest)).data,v.data);await assert.rejects(call({...voidRequest,operation_key:op()}),/ALREADY_VOIDED/);const sum=await read();assert.equal(sum.entries.length,3);assert.equal(sum.paid_cents,1000);assert.ok(sum.entries.some(e=>e.id===r.data.entry.id));});
 await check('snapshot totals distinguish unknown prices, zero and rounded fractional materials',async()=>{
 await db.query('select public.add_job_item($1::jsonb)',[JSON.stringify({business_id:biz,job_id:job,operation_key:op(),kind:'service',name:'Service',quantity_milli:1000,unit:'servicio',unit_price_cents:null,save_template:false})]);
 let sum=await read();assert.equal(sum.unpriced_count,1);assert.equal(sum.total_registered_cents,0);
 await db.exec('reset role');await db.query('update public.job_items set unit_price_cents=0 where job_id=$1',[job]);await asActor();sum=await read();assert.equal(sum.total_registered_cents,0);assert.equal(sum.unpriced_count,0);
 await db.exec('reset role');await db.query('update public.job_items set unit_price_cents=1250 where job_id=$1',[job]);await asActor();
 await db.query('select public.add_job_item($1::jsonb)',[JSON.stringify({business_id:biz,job_id:job,operation_key:op(),kind:'material',name:'Oil',quantity_milli:500,unit:'litro',unit_price_cents:101,supplied_by:'workshop',material_status:'used',save_template:false})]);
 sum=await read();assert.equal(sum.total_registered_cents,1301);assert.equal(sum.unpriced_count,0);
 });
 await check('delivered allows settlement; cancellation never auto-refunds and refuses new payment',async()=>{await db.exec('reset role');await db.query("update public.jobs set status='delivered' where id=$1",[job]);await asActor();await call(request(500));const before=await read();await db.exec('reset role');await db.query("update public.jobs set status='cancelled' where id=$1",[job]);await asActor();await assert.rejects(call(request()),/JOB_CLOSED/);assert.equal((await read()).paid_cents,before.paid_cents);assert.deepEqual((await call(first)).data,r.data);});
 await check('revoked, cross-tenant, missing profile, anonymous, direct writes and receipts denied',async()=>{
 await assert.rejects(read(biz2),/ACCESS_DENIED/);await assert.rejects(call({...request(),business_id:biz2}),/ACCESS_DENIED/);await asActor('00000000-0000-4000-8000-000000000099');await assert.rejects(read(),/ACCESS_DENIED/);await asActor(null,'anon');await assert.rejects(call(request()));await assert.rejects(read());await asActor();
 for(const q of ['insert into public.job_payment_entries default values','delete from public.job_payment_entries','update public.job_payment_entries set amount_cents=1','select * from private.payment_receipts'])await assert.rejects(db.exec(q));
 await db.exec(`reset role;update public.business_members set is_active=false where user_id='${actor}'`);await asActor();await assert.rejects(call(first),/ACCESS_DENIED/);await assert.rejects(read(),/ACCESS_DENIED/);
 await db.exec(`reset role;update public.business_members set is_active=true where user_id='${actor}'`);await asActor();
 });
 await check('event failure rolls back ledger, version and receipt; reinstall refuses without data loss',async()=>{
 await db.exec(`reset role;update public.jobs set status='new';create function public.fixture_fail_payment() returns trigger language plpgsql as $$begin raise exception 'fixture failure';end;$$;create trigger fixture_fail_payment before insert on public.job_events for each row execute function public.fixture_fail_payment();`);await asActor();const before=await read();const failed=request();await assert.rejects(call(failed),/fixture failure/);assert.deepEqual(await read(),before);
 await db.exec('reset role;drop trigger fixture_fail_payment on public.job_events;drop function public.fixture_fail_payment();');await asActor();await call(failed);
 await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('13_pagos_anticipos.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.equal((await read()).entries.length,5);
 });
 console.log(`Passed ${passed} payment runtime checks`);
}finally{await db.close();}
