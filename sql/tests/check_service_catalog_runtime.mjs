// Disposable PostgreSQL only; no Supabase, Auth or HTTP mutation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const db=new PGlite();let passed=0,seq=700;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const a='00000000-0000-4000-8000-000000000011', b='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',otherBiz='00000000-0000-4000-8000-000000000002';
const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
const asActor=async(id=a,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const edit=async(r)=>(await db.query('select public.edit_job_service($1::jsonb) as r',[JSON.stringify(r)])).rows[0].r;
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
 for(const f of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql'])await db.exec(sql(f));
 await db.exec(`reset role;insert into auth.users values ('${a}'),('${b}');insert into public.profiles(id,name) values ('${a}','Owner'),('${b}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${otherBiz}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${a}','owner'),('${biz}','${b}','operator');`);
 await asActor();const job=(await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify({business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Noise'})])).rows[0].r.data.job_id;
 const added=(await db.query('select public.add_job_item($1::jsonb) as r',[JSON.stringify({business_id:biz,job_id:job,operation_key:op(),kind:'service',name:'Original',quantity_milli:1000,unit:'servicio',unit_price_cents:1000,save_template:true})])).rows[0].r.data;
 const item=added.item_id;
 const snapshot=async()=> (await db.query('select * from public.job_items where id=$1',[item])).rows[0];
 let row=await snapshot();const originalTemplate=row.service_template_id;
 const request=(extra={})=>({business_id:biz,job_id:job,item_id:item,operation_key:op(),expected_item_version:row.item_version,service_status:row.service_status,name:row.name,description:row.description,note:row.note,unit_price_cents:row.unit_price_cents,warranty_months:row.warranty_months,warranty_coverage:row.warranty_coverage,warranty_exclusions:row.warranty_exclusions,...extra});
 const legacy=request({name:'Original edited',note:'Keep this note'});const legacyResult=await edit(legacy);row=await snapshot();
 await db.exec('reset role;set role postgres');
 await check('modified RPC is rejected before upgrade without overwriting it',async()=>{
  const original=sql('10_editar_realizar_servicios.sql').slice(sql('10_editar_realizar_servicios.sql').indexOf('create function public.edit_job_service'),sql('10_editar_realizar_servicios.sql').indexOf('revoke all on function public.edit_job_service')).replace('create function','create or replace function');
  await db.exec('grant work_tracking_service_editor to postgres');await db.exec(original.replace("if actor is null then", "-- fixture local divergence\n if actor is null then"));await db.exec('revoke work_tracking_service_editor from postgres');
  await assert.rejects(db.exec(sql('15_cambiar_servicio_catalogo.sql')),/SQL10 editor changed/);await db.exec('rollback');
  await db.exec('grant work_tracking_service_editor to postgres');await db.exec(original);await db.exec('revoke work_tracking_service_editor from postgres');
 });
 await check('install preserves legacy receipt/hash and limited writer boundary',async()=>{await db.exec(sql('15_cambiar_servicio_catalogo.sql'));await asActor();assert.deepEqual((await edit(legacy)).data,legacyResult.data);assert.equal((await snapshot()).service_template_id,originalTemplate);});
 const template=op(),foreignTemplate=op();
 await db.exec('reset role');await db.query(`insert into public.service_templates(id,business_id,name,description,unit_price_cents,warranty_months,warranty_coverage,warranty_exclusions,created_by) values ($1,$2,'Radiador','Replace radiator',85000,6,'Labor','Misuse',$3),($4,$5,'Foreign',null,null,null,null,null,$3)`,[template,biz,a,foreignTemplate,otherBiz]);await asActor();
 let linked,linkedResult;
 await check('owner replaces snapshot and catalog link on same row with audit and replay',async()=>{
  linked=request({service_template_id:template,name:'Radiador',description:'Replace radiator',unit_price_cents:85000,warranty_months:6,warranty_coverage:'Labor',warranty_exclusions:'Misuse'});linkedResult=await edit(linked);row=await snapshot();
  assert.equal(row.id,item);assert.equal(row.service_template_id,template);assert.equal(row.note,'Keep this note');assert.equal(row.service_status,'performed');assert.equal(row.item_version,3);assert.equal(linkedResult.data.service_template_id,template);
  const before=(await db.query('select count(*)::int as n from public.job_events where job_id=$1',[job])).rows[0].n;
  assert.deepEqual((await edit(linked)).data,linkedResult.data);assert.equal((await db.query('select count(*)::int as n from public.job_events where job_id=$1',[job])).rows[0].n,before);
  const event=(await db.query("select data from public.job_events where job_id=$1 and data->>'action'='service_updated' order by job_version desc limit 1",[job])).rows[0].data;
  assert.equal(event.before.service_template_id,originalTemplate);assert.equal(event.after.service_template_id,template);
  assert.equal((await db.query('select name from public.service_templates where id=$1',[template])).rows[0].name,'Radiador');
 });
 await check('no-op, ordinary old-format edit and detach preserve values without extra row',async()=>{
  const same=await edit(request({service_template_id:template}));assert.equal(same.data.changed,false);assert.equal((await snapshot()).item_version,3);
  await edit(request({unit_price_cents:90000}));row=await snapshot();assert.equal(row.service_template_id,template);assert.equal(row.unit_price_cents,90000);
  const detached=await edit(request({service_template_id:null}));row=await snapshot();assert.equal(detached.data.service_template_id,null);assert.equal(row.service_template_id,null);assert.equal(row.name,'Radiador');assert.equal(row.unit_price_cents,90000);assert.equal((await db.query('select count(*)::int as n from public.job_items where job_id=$1',[job])).rows[0].n,1);
 });
 await check('operator selects catalog; malformed/cross-tenant/stale/key conflict leave row intact',async()=>{
  await asActor(b);await edit(request({service_template_id:template}));row=await snapshot();
  const before=row;for(const bad of [request({service_template_id:foreignTemplate}),request({service_template_id:op()}),request({service_template_id:'bad'}),request({service_template_id:template,expected_item_version:1}),{...linked,name:'Other'}])await assert.rejects(edit(bad));assert.deepEqual(await snapshot(),before);
  await asActor();await assert.rejects(edit({...linked,name:'Other'}),/IDEMPOTENCY_CONFLICT/);
 });
 await check('delivered and cancelled reject new edits; confirmed replay remains valid',async()=>{
  for(const status of ['delivered','cancelled']){await db.exec('reset role');await db.query('update public.jobs set status=$1 where id=$2',[status,job]);await asActor();await assert.rejects(edit(request({service_template_id:null})),/JOB_CLOSED/);assert.deepEqual((await edit(linked)).data,linkedResult.data);}
  await db.exec("reset role;update public.jobs set status='new'");await asActor();
 });
 await check('direct writes/anonymous/revoked membership blocked',async()=>{
  for(const q of ['update public.job_items set service_template_id=null','delete from public.job_items','select * from private.service_edit_receipts'])await assert.rejects(db.exec(q));
  await asActor(null,'anon');await assert.rejects(edit(request({service_template_id:null})));
  await db.exec(`reset role;update public.business_members set is_active=false where user_id='${a}'`);await asActor();await assert.rejects(edit(linked),/ACCESS_DENIED/);
  await db.exec(`reset role;update public.business_members set is_active=true where user_id='${a}'`);await asActor();
 });
 await check('event failure rolls back link/version/receipt, reinstall refuses without losing replay',async()=>{
  await db.exec(`reset role;create function public.fixture_fail_catalog_edit() returns trigger language plpgsql as $$begin raise exception 'fixture failure';end;$$;create trigger fixture_fail_catalog_edit before insert on public.job_events for each row execute function public.fixture_fail_catalog_edit();`);await asActor();const before=await snapshot(),failed=request({service_template_id:null});await assert.rejects(edit(failed),/fixture failure/);assert.deepEqual(await snapshot(),before);
  await db.exec('reset role;drop trigger fixture_fail_catalog_edit on public.job_events;drop function public.fixture_fail_catalog_edit();');await asActor();await edit(failed);row=await snapshot();
  await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('15_cambiar_servicio_catalogo.sql')),/never reinstall/);await db.exec('rollback');await asActor();assert.deepEqual((await edit(linked)).data,linkedResult.data);
 });
 console.log(`Passed ${passed} catalog edit runtime checks`);
}finally{await db.close();}
