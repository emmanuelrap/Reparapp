import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const db=new PGlite();let passed=0,seq=900;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000011',operator='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',foreign='00000000-0000-4000-8000-000000000002';
const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const asActor=async(id=actor,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const batch=async(ids,business=biz)=>(await db.query('select public.read_job_payment_summaries($1::jsonb) as r',[JSON.stringify({business_id:business,job_ids:ids})])).rows[0].r;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to authenticated,anon,service_role;grant execute on function auth.uid() to public;
 create role fixture_admin superuser;set session authorization fixture_admin;alter role postgres rename to fixture_bootstrap;
 create role postgres nologin nosuperuser createrole createdb nobypassrls;grant usage,create on schema public to postgres with grant option;
 alter schema auth owner to fixture_bootstrap;grant usage on schema auth to postgres;alter table auth.users owner to postgres;alter function auth.uid() owner to postgres;
 do $$begin execute format('grant create on database %I to postgres',current_database());end;$$;set role postgres;`);
 for(const file of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql','12_inicio_taller.sql','13_pagos_anticipos.sql'])await db.exec(sql(file));
 await db.exec(sql('36_resumen_financiero_listado.sql'));
 await db.exec(`reset role;insert into auth.users values ('${actor}'),('${operator}');insert into public.profiles(id,name) values ('${actor}','Owner'),('${operator}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${foreign}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${actor}','owner'),('${biz}','${operator}','operator');`);
 await asActor();const jobs=[];
 for(let n=0;n<3;n++){const r=(await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify({business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Equipment'},intake_reason:'Review'})])).rows[0].r;jobs.push(r.data.job_id);}
 await check('batch preserves unknown empty totals and exact requested jobs',async()=>{const r=await batch(jobs);assert.equal(r.business_id,biz);assert.equal(r.items.length,3);for(const s of r.items){assert.equal(s.item_count,0);assert.equal(s.paid_cents,0);assert.equal(s.total_registered_cents,0);}assert.equal((await batch([jobs[1]])).items[0].job_id,jobs[1]);});
 const add=async(job,price,quantity=1000)=>db.query('select public.add_job_item($1::jsonb)',[JSON.stringify({business_id:biz,job_id:job,operation_key:op(),kind:'service',name:'Service',quantity_milli:quantity,unit:'servicio',unit_price_cents:price,save_template:false})]);
 await add(jobs[0],101);await add(jobs[0],null);await add(jobs[1],0);
 await db.query('select public.add_job_item($1::jsonb)',[JSON.stringify({business_id:biz,job_id:jobs[0],operation_key:op(),kind:'material',name:'Material',quantity_milli:500,unit:'litro',unit_price_cents:101,supplied_by:'workshop',material_status:'used',save_template:false})]);
 const today=(await db.query("select to_char(now() at time zone 'America/Mazatlan','YYYY-MM-DD') as d")).rows[0].d;
 const pay=async(amount)=>(await db.query('select public.write_job_payment($1::jsonb) as r',[JSON.stringify({business_id:biz,job_id:jobs[0],operation_key:op(),action:'record',amount_cents:amount,paid_on:today,method:'cash',note:null})])).rows[0].r;
 const paid=await pay(200);await pay(50);
 await db.query('select public.write_job_payment($1::jsonb)',[JSON.stringify({business_id:biz,job_id:jobs[0],operation_key:op(),action:'void',payment_id:paid.data.entry.id,reason:'Correction'})]);
 await check('independent aggregates match existing detail summary without multiplying lines or voids',async()=>{
 const r=await batch(jobs);for(const id of jobs){const s=r.items.find(s=>s.job_id===id),detail=(await db.query('select public.read_job_payments($1::jsonb) as r',[JSON.stringify({business_id:biz,job_id:id})])).rows[0].r;
 for(const key of ['job_version','status','item_count','unpriced_count','total_registered_cents','paid_cents'])assert.equal(s[key],detail[key]);}
 const s=r.items.find(s=>s.job_id===jobs[0]);assert.equal(s.total_registered_cents,152);assert.equal(s.paid_cents,50);assert.equal(s.entry_count,3);assert.equal(s.unpriced_count,1);
 });
 await check('operator reads the same batch, foreign and absent jobs never yield partial results',async()=>{
 await asActor(operator);assert.equal((await batch(jobs)).items.length,3);await assert.rejects(batch(jobs,foreign),/ACCESS_DENIED/);await assert.rejects(batch([jobs[0],op()]),/REFERENCE_UNAVAILABLE/);
 });
 await check('invalid, duplicate and oversized requests are rejected',async()=>{
 for(const ids of [[],[jobs[0],jobs[0]],Array(21).fill(jobs[0]),['invalid'],[null]])await assert.rejects(batch(ids),/VALIDATION_ERROR/);
 await assert.rejects(db.query('select public.read_job_payment_summaries($1::jsonb)',[JSON.stringify({business_id:biz,job_ids:jobs,actor_id:actor})]),/VALIDATION_ERROR/);
 });
 await check('revoked and anonymous access denied; function remains invoker and ledger unchanged',async()=>{
 await asActor();const before=await batch(jobs);
 await db.exec(`reset role;update public.business_members set is_active=false where user_id='${actor}'`);await asActor();await assert.rejects(batch(jobs),/ACCESS_DENIED/);
 await asActor(null,'anon');await assert.rejects(batch(jobs));await asActor(operator);assert.deepEqual(await batch(jobs),before);
 await db.exec('reset role');assert.equal((await db.query("select prosecdef from pg_proc where oid='public.read_job_payment_summaries(jsonb)'::regprocedure")).rows[0].prosecdef,false);
 });
 await check('reinstall rolls back and preserves original read function',async()=>{
 await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('36_resumen_financiero_listado.sql')),/already exists/);await db.exec('rollback');await asActor(operator);assert.equal((await batch(jobs)).items.length,3);
 });
 console.log(`Passed ${passed} financial batch runtime checks`);
}finally{await db.close();}
