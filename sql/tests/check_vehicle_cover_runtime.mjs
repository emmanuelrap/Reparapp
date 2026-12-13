// Disposable PostgreSQL only; modeled Storage metadata, not real object bytes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const f=await createCatalogFixture(),{db,a,b,biz,biz2,op,asActor,call}=f;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
let count=0;const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
try{
 await db.exec(`reset role;create schema storage authorization postgres;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;
 alter table storage.objects enable row level security;
 grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
 for(const n of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','20_foto_principal_vehiculo.sql'])await db.exec(sql(n));
 await asActor();
 const receive=()=>call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Revisión'});
 const j=(await receive()).data,other=(await receive()).data;
 async function photo(job,kind='photo',complete=true){
  const id=op(),video=kind==='video',r={id,business_id:biz,job_id:job,created_by:a,kind,category:video?'progress':'vehicle',caption:null,object_path:`${biz}/${job}/${id}.${video?'mp4':'jpg'}`,mime:video?'video/mp4':'image/jpeg',size_bytes:100,width:100,height:100,duration_ms:video?1000:null,content_hash:'a'.repeat(64)};
  const keys=Object.keys(r);await db.query(`insert into public.job_media(${keys.join(',')}) values(${keys.map((_,i)=>'$'+(i+1)).join(',')})`,Object.values(r));
  if(complete){await db.query('insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)',['workshop-media',r.object_path,JSON.stringify({size:100,mimetype:r.mime})]);await db.query("update public.job_media set state='ready' where id=$1",[id]);}return id;
 }
 const image=await photo(j.job_id),foreign=await photo(other.job_id),video=await photo(j.job_id,'video'),pending=await photo(j.job_id,'photo',false);
 const read=()=>call('read_vehicle_covers',{business_id:biz,vehicle_ids:[j.vehicle_id]}),options=cursor=>call('read_vehicle_photos',{business_id:biz,vehicle_id:j.vehicle_id,cursor:cursor??null});
 const request={business_id:biz,vehicle_id:j.vehicle_id,operation_key:op(),expected_version:0,media_id:image};let result;
 await check('initial null, ready option, set/no-op/replay and immutable object metadata',async()=>{
  assert.equal((await read()).items[0].version,0);assert.equal((await read()).items[0].media,null);
  assert.deepEqual((await options()).items.map(i=>i.id),[image]);result=await call('write_vehicle_cover',request);assert.equal(result.data.version,1);
  assert.deepEqual((await call('write_vehicle_cover',request)).data,result.data);assert.equal((await read()).items[0].media.id,image);
  assert.equal((await call('write_vehicle_cover',{...request,operation_key:op(),expected_version:1})).data.changed,false);
 });
 await check('wrong vehicle, pending, video, spoofed fields, version and altered replay refused',async()=>{
  for(const media_id of [foreign,video,pending])await assert.rejects(call('write_vehicle_cover',{...request,operation_key:op(),expected_version:1,media_id}),/REFERENCE_UNAVAILABLE/);
  await assert.rejects(call('write_vehicle_cover',{...request,media_id:null}),/IDEMPOTENCY_CONFLICT/);
  await assert.rejects(call('write_vehicle_cover',{...request,operation_key:op()}),/VERSION_CONFLICT/);
  await assert.rejects(call('write_vehicle_cover',{...request,operation_key:op(),expected_version:1,updated_by:b}),/VALIDATION_ERROR/);
 });
 await check('operator can clear; does not delete original attachment or change vehicle/job version',async()=>{
  await asActor(b);const cleared=await call('write_vehicle_cover',{...request,operation_key:op(),expected_version:1,media_id:null});assert.equal(cleared.data.version,2);assert.equal((await read()).items[0].media,null);
  assert.equal((await db.query('select state from public.job_media where id=$1',[image])).rows[0].state,'ready');assert.equal((await db.query('select version from public.vehicles where id=$1',[j.vehicle_id])).rows[0].version,1);await asActor();
 });
 await check('cross-tenant/anonymous/no-direct-write boundary and private receipt',async()=>{
  await assert.rejects(call('read_vehicle_covers',{business_id:biz2,vehicle_ids:[j.vehicle_id]}),/ACCESS_DENIED/);
  await assert.rejects(call('read_vehicle_covers',{business_id:biz,vehicle_ids:[op()]}),/REFERENCE_UNAVAILABLE/);
  await db.exec('reset role');assert.deepEqual((await db.query("select has_table_privilege('authenticated','private.vehicle_covers','SELECT,INSERT,UPDATE,DELETE') as direct,has_schema_privilege('work_tracking_covers','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_covers','SET') as delegated")).rows[0],{direct:false,managed:false,delegated:false});
  await asActor(null,'anon');await assert.rejects(read(),/permission denied/);await asActor();
 });
 await check('audit failure rolls back cover version and receipt',async()=>{
  await db.exec("reset role;create function private.fail_cover_audit() returns trigger language plpgsql as $$begin raise exception 'audit_failure';end;$$;create trigger fail_cover_audit before insert on private.cover_events for each row execute function private.fail_cover_audit();");await asActor();
  const r={...request,operation_key:op(),expected_version:2};await assert.rejects(call('write_vehicle_cover',r),/audit_failure/);assert.equal((await read()).items[0].version,2);
  await db.exec('reset role;drop trigger fail_cover_audit on private.cover_events');await asActor();assert.equal((await call('write_vehicle_cover',r)).replayed,false);
 });
 await check('bounded batch/strict cursor, pagination and membership revocation',async()=>{
  await assert.rejects(call('read_vehicle_covers',{business_id:biz,vehicle_ids:Array(51).fill(j.vehicle_id)}),/VALIDATION_ERROR/);
  // Further visits of the same vehicle demonstrate genuine cross-job pagination.
  for(let n=0;n<2;n++){const visit=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'existing',id:j.customer_id},vehicle:{mode:'existing',id:j.vehicle_id},intake_reason:'Visita'})).data;for(let i=0;i<11;i++)await photo(visit.job_id);}
  const first=await options();assert.equal(first.items.length,20);const second=await options(first.next_cursor);assert.equal(second.items.length,3);assert.equal(second.next_cursor,null);assert.equal(new Set([...first.items,...second.items].map(i=>i.id)).size,23);
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${a}'`);await asActor();await assert.rejects(call('write_vehicle_cover',request),/ACCESS_DENIED/);await assert.rejects(read(),/ACCESS_DENIED/);
 });
 console.log(`${count} vehicle cover checks passed`);
}finally{await db.close();}
