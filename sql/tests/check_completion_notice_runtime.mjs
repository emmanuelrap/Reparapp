// Disposable PostgreSQL: synthetic JWT identities, modeled Storage, no external messages.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const {db,a,b,biz,biz2,op,asActor,call}=await createCatalogFixture();let count=0;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
try{
 await db.exec(`reset role;create schema storage authorization postgres;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
 for(const n of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql'])await db.exec(sql(n));
 const before=(await db.query("select prosrc from pg_proc where oid='public.update_job_followup(jsonb)'::regprocedure")).rows[0].prosrc;
 await db.exec(sql('23_aviso_terminacion.sql'));await asActor();
 const received=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente',phone:'3111234567'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Nota privada'})).data;
 const job=received.job_id,read=()=>call('read_completion_notice',{business_id:biz,job_id:job});let version=1;
 const change=async(status,reason=null)=>{const r={business_id:biz,job_id:job,operation_key:op(),expected_job_version:version,action:'change_status',status,reason,delivered_on:null};const result=await call('update_job_followup',r);version=result.data.job_version;return {r,result};};
 let completion,notice;
 await check('completion creates suggestion without UI, replay/no-op do not duplicate and snapshots stay immutable',async()=>{
  assert.equal((await read()).entry,null);await change('in_progress');completion=await change('completed');
  notice=(await read()).entry;assert.equal(notice.snapshot_mode,'at_completion');assert.equal(notice.job_version,3);assert.equal(notice.handling,null);assert.equal(notice.snapshot.customer_name,'Cliente');assert.equal(notice.snapshot.vehicle_description,'Auto');assert.equal('intake_reason' in notice.snapshot,false);assert.equal('internal_note' in notice.snapshot,false);
  await call('update_job_followup',completion.r);await change('completed');assert.equal((await read()).entry.event_id,notice.event_id);
  const fields=(await call('read_business_settings',{business_id:biz})).fields;
  await call('write_business_settings',{business_id:biz,operation_key:op(),expected_version:0,fields:{...fields,signature:'Firma nueva',template_completed:'Hola {cliente}, tu {vehiculo} está listo'}});
  assert.equal((await read()).entry.snapshot.settings.signature,null);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from private.completion_notices')).rows[0].n,1);assert.equal((await db.query("select prosrc from pg_proc where oid='public.update_job_followup(jsonb)'::regprocedure")).rows[0].prosrc,before);await asActor();
 });
 await check('operator dismisses exactly once, conflicting handling rejected and no commercial mutation',async()=>{
  await asActor(b);const r={business_id:biz,job_id:job,event_id:notice.event_id,operation_key:op(),handling:'dismissed'};
  const result=await call('handle_completion_notice',r);assert.equal(result.data.handled_by,b);assert.equal(result.data.handling,'dismissed');assert.equal((await call('handle_completion_notice',r)).replayed,true);
  await assert.rejects(call('handle_completion_notice',{...r,handling:'used'}),/NOTICE_HANDLED/);
  assert.equal((await db.query('select version from public.jobs where id=$1',[job])).rows[0].version,version);await asActor();
 });
 await check('reopening hides old notice; recompleting creates new one with current settings',async()=>{
  await change('in_progress','Revisión');assert.equal((await read()).entry,null);await change('completed');
  const next=(await read()).entry;assert.notEqual(next.event_id,notice.event_id);assert.equal(next.snapshot.settings.signature,'Firma nueva');assert.equal(next.handling,null);notice=next;
  const used={business_id:biz,job_id:job,event_id:notice.event_id,operation_key:op(),handling:'used'};assert.equal((await call('handle_completion_notice',used)).data.handling,'used');
  await change('in_progress','Revisión adicional');assert.equal((await read()).entry,null);assert.equal((await call('handle_completion_notice',used)).replayed,true);await change('completed');notice=(await read()).entry;
 });
 await check('suggestion failure preserves completed work/event and exposes recoverable pending source',async()=>{
  await change('in_progress','Comprobar');
  await db.exec("reset role;create function private.fail_completion_capture() returns trigger language plpgsql as $$begin raise exception 'suggestion_failure';end;$$;create trigger fail_completion_capture before insert on private.completion_notices for each row execute function private.fail_completion_capture()");await asActor();
  await change('completed');assert.equal((await db.query('select status from public.jobs where id=$1',[job])).rows[0].status,'completed');await assert.rejects(read(),/suggestion_failure/);
  await db.exec('reset role;drop trigger fail_completion_capture on private.completion_notices');await asActor();
  notice=(await read()).entry;assert.equal(notice.snapshot_mode,'recovered');assert.equal((await read()).entry.event_id,notice.event_id);
 });
 await check('stale pending notice cannot be used after reopen/new completion; unknown/spoofed handling refused',async()=>{
  const old=notice;await change('in_progress','Revisión');const r={business_id:biz,job_id:job,event_id:old.event_id,operation_key:op(),handling:'used'};
  await assert.rejects(call('handle_completion_notice',r),/NOTICE_STALE/);await change('completed');await assert.rejects(call('handle_completion_notice',r),/NOTICE_STALE/);notice=(await read()).entry;
  for(const patch of [{handling:'sent'},{handling:null},{handled_by:b},{snapshot:{}},{event_id:op()}])await assert.rejects(call('handle_completion_notice',{...r,event_id:notice.event_id,...patch}));
 });
 await check('cross tenant/anonymous/immutable/Auth/role boundaries and revocation',async()=>{
  await assert.rejects(call('read_completion_notice',{business_id:biz2,job_id:job}),/ACCESS_DENIED/);await assert.rejects(db.query('select * from private.completion_notices'),/permission denied/);
  await db.exec('reset role');assert.deepEqual((await db.query("select has_table_privilege('authenticated','private.completion_notices','UPDATE') as direct,has_column_privilege('work_tracking_completion','private.completion_notices','snapshot','UPDATE') as mutable,has_schema_privilege('work_tracking_completion','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_completion','SET') as delegated")).rows[0],{direct:false,mutable:false,managed:false,delegated:false});
  await asActor(null,'anon');await assert.rejects(read(),/permission denied/);await asActor();
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${a}'`);await asActor();await assert.rejects(read(),/ACCESS_DENIED/);
 });
 console.log(`${count} completion notice SQL checks passed; disposable DB only.`);
}catch(e){console.error(e.message);if(e.position){const p=Number(e.position);console.error('SQL near '+String(e.query??'').slice(Math.max(0,p-100),p+100));}process.exitCode=1;}finally{await db.close();}
