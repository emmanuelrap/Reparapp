// Disposable PostgreSQL; synthetic JWT subjects and modeled Storage, not real sending.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const {db,a,b,biz,biz2,op,asActor,call}=await createCatalogFixture();let count=0;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
try{
 await db.exec(`reset role;create schema storage authorization postgres;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;
 grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
 for(const n of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql'])await db.exec(sql(n));
 await asActor();const job=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Revisión'})).data.job_id;
 const request={business_id:biz,job_id:job,operation_key:op(),channel:'whatsapp',phone:'523111234567',content_text:'  Hola\n🙂\n',artifact:null};
 const prepare=r=>call('prepare_customer_message',r),list=cursor=>call('read_customer_messages',{business_id:biz,job_id:job,cursor:cursor??null});
 let entry;
 await check('immutable exact preparation, replay and recorded observable outcome',async()=>{
  const result=await prepare(request);entry=result.data;assert.equal(entry.content_text,request.content_text);assert.equal(entry.outcome,'prepared');
  assert.equal((await prepare(request)).replayed,true);assert.equal((await list()).items.length,1);assert.equal('content_text' in (await list()).items[0],false);
  const r={business_id:biz,job_id:job,preparation_id:entry.id,outcome:'opened'};const saved=await call('record_customer_message_outcome',r);assert.equal(saved.data.outcome,'opened');assert.equal((await call('record_customer_message_outcome',r)).replayed,true);
  assert.equal((await call('read_customer_messages',{business_id:biz,job_id:job,preparation_id:entry.id})).entry.content_text,request.content_text);
  assert.equal((await prepare(request)).data.outcome,'opened');await assert.rejects(prepare({...request,content_text:'Changed'}),/IDEMPOTENCY_CONFLICT/);
  await assert.rejects(call('record_customer_message_outcome',{...r,outcome:'unconfirmed'}),/IDEMPOTENCY_CONFLICT/);
 });
 await check('operator reads shared history but cannot claim another actor outcome',async()=>{
  await asActor(b);assert.equal((await list()).items[0].id,entry.id);
  await assert.rejects(call('record_customer_message_outcome',{business_id:biz,job_id:job,preparation_id:entry.id,outcome:'opened'}),/REFERENCE_UNAVAILABLE/);
  assert.equal((await prepare({...request,operation_key:op(),channel:'share',phone:''})).data.actor_user_id,b);await asActor();
 });
 await check('strict fields, bounds, channel combinations and no delivery claims',async()=>{
  for(const patch of [{channel:'sent'},{channel:null},{phone:4},{phone:'x'.repeat(41)},{content_text:''},{content_text:null},{content_text:'x'.repeat(400001)},{actor_user_id:b},{artifact:{}},{channel:'file',phone:'',artifact:null}])await assert.rejects(prepare({...request,operation_key:op(),...patch}),/VALIDATION_ERROR/);
  for(const outcome of ['sent','delivered','read','downloaded',null])await assert.rejects(call('record_customer_message_outcome',{business_id:biz,job_id:job,preparation_id:entry.id,outcome}),/VALIDATION_ERROR/);
  await assert.rejects(list({at:'not a date',id:op()}),/VALIDATION_ERROR/);
 });
 await check('summary artifact whitelists and ready evidence belongs to this job',async()=>{
  const artifact={name:'resumen.png',mime:'image/png',media_id:null,page:0,total_pages:1,content_text:'Hola 🙂'};
  const r={...request,operation_key:op(),channel:'file',phone:'',artifact};const image=(await prepare(r)).data;
  assert.deepEqual(image.artifact,artifact);assert.equal((await call('record_customer_message_outcome',{business_id:biz,job_id:job,preparation_id:image.id,outcome:'downloaded'})).data.outcome,'downloaded');
  for(const change of [{page:1},{total_pages:0},{name:null},{mime:null},{object_path:'secret'},{content_text:'x'.repeat(10001)}])await assert.rejects(prepare({...r,operation_key:op(),artifact:{...artifact,...change}}),/VALIDATION_ERROR/);
  await assert.rejects(prepare({...r,operation_key:op(),artifact:{name:'avance.jpg',mime:'image/jpeg',media_id:op(),page:null,total_pages:null,content_text:null}}),/REFERENCE_UNAVAILABLE/);
  const other=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Otro'},vehicle:{mode:'new',description:'Otro auto'},intake_reason:'Revisión'})).data.job_id;
  async function photo(target,ready){const id=op(),path=`${biz}/${target}/${id}.jpg`;await db.query('insert into public.job_media(id,business_id,job_id,created_by,kind,category,object_path,mime,size_bytes,width,height,content_hash) values($1,$2,$3,$4,\'photo\',\'progress\',$5,\'image/jpeg\',100,100,100,$6)',[id,biz,target,a,path,'a'.repeat(64)]);if(ready){await db.query('insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)',['workshop-media',path,JSON.stringify({size:100,mimetype:'image/jpeg'})]);await db.query("update public.job_media set state='ready' where id=$1",[id]);}return id;}
  const ready=await photo(job,true),pending=await photo(job,false),foreign=await photo(other,true);
  const media={name:'avance.jpg',mime:'image/jpeg',media_id:ready,page:null,total_pages:null,content_text:null};
  const mediaRequest={...r,operation_key:op(),artifact:media};assert.deepEqual((await prepare(mediaRequest)).data.artifact,media);
  for(const media_id of [pending,foreign])await assert.rejects(prepare({...mediaRequest,operation_key:op(),artifact:{...media,media_id}}),/REFERENCE_UNAVAILABLE/);
  for(const patch of [{name:null},{name:'../private.jpg'},{mime:'video/mp4'},{page:0},{content_text:'caption'}])await assert.rejects(prepare({...mediaRequest,operation_key:op(),artifact:{...media,...patch}}),/VALIDATION_ERROR/);
  assert.equal((await db.query('select version from public.jobs where id=$1',[job])).rows[0].version,1);
 });
 await check('keyset pagination retains every preparation without content in list',async()=>{
  for(let i=0;i<23;i++)await prepare({...request,operation_key:op(),content_text:'Mensaje '+i});
  let cursor=null,ids=[];do{const page=await list(cursor);assert.ok(page.items.length<=20);assert.ok(page.items.every(r=>!('content_text' in r)));ids.push(...page.items.map(r=>r.id));cursor=page.next_cursor;}while(cursor);
  assert.equal(ids.length,27);assert.equal(new Set(ids).size,27);
 });
 await check('outcome insertion failure leaves immutable preparation and allows identical retry',async()=>{
  const p=(await prepare({...request,operation_key:op()})).data;const r={business_id:biz,job_id:job,preparation_id:p.id,outcome:'unconfirmed'};
  await db.exec("reset role;create function private.fail_message_outcome() returns trigger language plpgsql as $$begin raise exception 'outcome_failure';end;$$;create trigger fail_message_outcome before insert on private.message_outcomes for each row execute function private.fail_message_outcome()");await asActor();
  await assert.rejects(call('record_customer_message_outcome',r),/outcome_failure/);assert.equal((await call('read_customer_messages',{business_id:biz,job_id:job,preparation_id:p.id})).entry.outcome,'prepared');
  await db.exec('reset role;drop trigger fail_message_outcome on private.message_outcomes');await asActor();assert.equal((await call('record_customer_message_outcome',r)).replayed,false);
 });
 await check('cross tenant, anonymous, immutable/direct/Auth/role boundaries and revocation',async()=>{
  await assert.rejects(call('read_customer_messages',{business_id:biz2,job_id:job}),/ACCESS_DENIED/);await assert.rejects(prepare({...request,business_id:biz2}),/ACCESS_DENIED/);
  await assert.rejects(db.query('select * from private.message_preparations'),/permission denied/);
  await db.exec('reset role');assert.deepEqual((await db.query("select has_table_privilege('authenticated','private.message_preparations','INSERT') as direct,has_table_privilege('work_tracking_messages','private.message_preparations','UPDATE') as mutable,has_schema_privilege('work_tracking_messages','auth','USAGE') as managed,pg_has_role('postgres','work_tracking_messages','SET') as delegated")).rows[0],{direct:false,mutable:false,managed:false,delegated:false});
  await asActor(null,'anon');await assert.rejects(list(),/permission denied/);await asActor();
  await db.exec(`reset role;update public.business_members set is_active=false where business_id='${biz}' and user_id='${a}'`);await asActor();await assert.rejects(list(),/ACCESS_DENIED/);await assert.rejects(prepare(request),/ACCESS_DENIED/);
 });
 console.log(`${count} message history SQL checks passed; disposable DB only.`);
}catch(e){console.error(e.message);if(e.position){const p=Number(e.position);console.error('SQL position '+p+': '+String(e.query??'').slice(Math.max(0,p-120),p+120));}if(e.internalPosition){const p=Number(e.internalPosition);console.error('Function position '+p+': '+String(e.internalQuery??'').slice(Math.max(0,p-120),p+120));}process.exitCode=1;}finally{await db.close();}
