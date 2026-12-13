import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js', import.meta.url));
const db=new PGlite();let passed=0;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const sql=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
const asActor=async(id=actor,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const home=async(business_id=biz,cursor=null)=>(await db.query('select public.read_workshop_home($1::jsonb) as r',[JSON.stringify({business_id,cursor})])).rows[0].r;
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

 for(const file of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql'])await db.exec(sql(file));
 await check('12 installs as limited postgres; invoker retains protected reads',async()=>{await db.exec(sql('12_inicio_taller.sql'));const r=(await db.query("select prosecdef from pg_proc where oid='public.read_workshop_home(jsonb)'::regprocedure")).rows[0];assert.equal(r.prosecdef,false);});
 await db.exec(`reset role;insert into auth.users values ('${actor}'),('${other}');insert into public.profiles(id,name) values ('${actor}','Owner'),('${other}','Other');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${actor}','owner'),('${biz2}','${other}','owner');`);
 await asActor();
 const jobs=[];
 for(let i=0;i<31;i++){
 const request={business_id:biz,operation_key:`00000000-0000-4000-8000-${String(300+i).padStart(12,'0')}`,customer:{mode:'new',name:'Client '+i},vehicle:{mode:'new',description:'Auto '+i},intake_reason:'Noise'};
 jobs.push((await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify(request)])).rows[0].r.data.job_id);
 }
 await db.exec(`reset role;update public.jobs set planned_delivery_date=(now() at time zone 'America/Mazatlan')::date-1 where business_id='${biz}';`);
 await db.query("update public.jobs set status='blocked' where id=$1",[jobs[0]]);
 await db.query("update public.jobs set status='completed',planned_delivery_date=null where id=$1",[jobs[1]]);
 await db.query("update public.jobs set status='blocked',planned_delivery_date=null where id=$1",[jobs[2]]);
 await db.query("update public.jobs set status='in_progress',planned_delivery_date=(now() at time zone 'America/Mazatlan')::date where id=$1",[jobs[3]]);
 await db.query("update public.jobs set status='delivered' where id=$1",[jobs[4]]);
 await db.query("update public.jobs set status='cancelled' where id=$1",[jobs[5]]);
 await db.query("update public.jobs set planned_delivery_date=(now() at time zone 'America/Mazatlan')::date+1 where id=$1",[jobs[6]]);
 await asActor();let first;
 await check('exact global counts, overlap once and bounded first page',async()=>{
 first=await home();assert.equal(first.total,31);assert.equal(first.priority_count,28);assert.equal(first.items.length,20);assert.ok(first.next_cursor);
 assert.deepEqual(first.counts,{new:25,in_progress:1,blocked:2,completed:1,delivered:1,cancelled:1});
 assert.equal(first.day,(await db.query("select to_char(now() at time zone 'America/Mazatlan','YYYY-MM-DD') as d")).rows[0].d);
 });
 await check('keyset visits each priority once; global counts independent of page',async()=>{
 const second=await home(biz,first.next_cursor);assert.deepEqual(second.counts,first.counts);assert.equal(second.total,31);assert.equal(second.items.length,8);assert.equal(second.next_cursor,null);
 const ids=[...first.items,...second.items].map(j=>j.id);assert.equal(new Set(ids).size,28);assert.ok(ids.includes(jobs[0]));assert.ok(!ids.includes(jobs[4])&&!ids.includes(jobs[5])&&!ids.includes(jobs[6]));
 assert.equal(second.items.at(-1).id,jobs[1]);
 });
 await check('invalid and old-day cursors rejected',async()=>{
 for(const change of [{rank:0.5},{date:'2026-02-30'},{id:'bad'},{extra:1}])await assert.rejects(home(biz,{...first.next_cursor,...change}),/VALIDATION_ERROR/);
 await assert.rejects(home(biz,{...first.next_cursor,day:'2000-01-01'}),/DAY_CHANGED/);
 });
 await check('cross-tenant, revoked, missing profile, anonymous and direct write fail closed',async()=>{
 await assert.rejects(home(biz2),/ACCESS_DENIED/);await asActor(other);assert.equal((await home(biz2)).total,0);await assert.rejects(home(),/ACCESS_DENIED/);
 await asActor(null,'anon');await assert.rejects(home());await asActor();await assert.rejects(db.exec("update public.jobs set status='new'"));
 await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}'`);await asActor();await assert.rejects(home(),/ACCESS_DENIED/);
 await db.exec(`reset role;update public.business_members set is_active=true where business_id='${biz}'`);await asActor('00000000-0000-4000-8000-000000000099');await assert.rejects(home(),/ACCESS_DENIED/);await asActor();
 });
 await check('timezone authority changes day and rejects previous cursor',async()=>{
 await db.exec(`reset role;update public.businesses set timezone='Pacific/Kiritimati' where id='${biz}'`);await asActor();const east=await home();
 await db.exec(`reset role;update public.businesses set timezone='Etc/GMT+12' where id='${biz}'`);await asActor();const west=await home();assert.notEqual(east.day,west.day);
 await assert.rejects(home(biz,east.next_cursor??{day:east.day,rank:0,date:east.day,id:jobs[0]}),/DAY_CHANGED/);
 });
 await check('reads never alter jobs, history or receipts; reinstall rolls back',async()=>{
 await db.exec('reset role');const stats=async()=>(await db.query('select (select sum(version) from public.jobs) as versions,(select count(*) from public.job_events) as events,(select count(*) from private.operation_receipts) as receipts')).rows[0];
 const before=await stats();await asActor();await home();await db.exec('reset role');assert.deepEqual(await stats(),before);
 await db.exec('set role postgres');await assert.rejects(db.exec(sql('12_inicio_taller.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.equal((await home()).total,31);
 });
 console.log(`Passed ${passed} home runtime checks`);
}finally{await db.close();}
