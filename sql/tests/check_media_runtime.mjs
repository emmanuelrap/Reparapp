import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(new URL('../../.atl/reception-pg-runtime/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url));
const db=new PGlite();let passed=0,seq=700;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const actor='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000012',biz='00000000-0000-4000-8000-000000000001',biz2='00000000-0000-4000-8000-000000000002';
const op=()=>`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
const asActor=async(id=actor,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);};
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
    create schema storage authorization postgres;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
    alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;
    alter table storage.objects enable row level security;
    grant usage on schema storage to postgres,authenticated,anon;
    grant select,insert,update,delete on storage.objects to authenticated,anon;
    -- Deliberately broad pre-existing policies: restrictive new-bucket guards must still hold.
    create policy existing_permissive on storage.objects for all to authenticated,anon using(true) with check(true);
    set role postgres;`);

 for(const f of ['00_base_unificada.sql','04_lectura_protegida.sql','05_recepcion_transaccional.sql','06_reparar_identidad_recepcion.sql','07_vehiculos_por_cliente.sql','08_servicios_insumos.sql','09_servicios_en_recepcion.sql','10_editar_realizar_servicios.sql','11_seguimiento_trabajos.sql','12_inicio_taller.sql','13_pagos_anticipos.sql'])await db.exec(sql(f));
 await db.exec(`reset role;insert into auth.users values ('${actor}'),('${other}');insert into public.profiles(id,name) values ('${actor}','Owner'),('${other}','Operator');insert into public.businesses(id,name,timezone) values ('${biz}','A','America/Mazatlan'),('${biz2}','B','America/Mazatlan');insert into public.business_members(business_id,user_id,role) values ('${biz}','${actor}','owner'),('${biz}','${other}','operator');`);
 await asActor();const received=(await db.query('select public.receive_job($1::jsonb) as r',[JSON.stringify({business_id:biz,operation_key:op(),customer:{mode:'new',name:'Client'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Noise'})])).rows[0].r.data;

 const job=received.job_id;
 await db.exec('reset role;set role postgres');
 await check('14 installs private bucket without Auth delegation or elevated functions',async()=>{
  await db.exec(sql('14_fotos_videos.sql'));
  const bucket=(await db.query("select * from storage.buckets where id='workshop-media'")).rows[0];assert.equal(bucket.public,false);assert.equal(Number(bucket.file_size_limit),20971520);
  assert.equal((await db.query("select prosecdef from pg_proc where oid='public.check_job_media()'::regprocedure")).rows[0].prosecdef,false);
 });
 await asActor();
 const request=(id=op(),who=actor,b= biz)=>({id,business_id:b,job_id:job,created_by:who,kind:'video',category:'progress',caption:null,object_path:`${b}/${job}/${id}.mp4`,mime:'video/mp4',size_bytes:100,width:1920,height:1080,duration_ms:30000,content_hash:'a'.repeat(64)});
 const insert=async(r)=>{const keys=Object.keys(r);await db.query(`insert into public.job_media(${keys.join(',')}) values(${keys.map((_,i)=>'$'+(i+1)).join(',')})`,Object.values(r));};
 const object=async(r,metadata={size:100,mimetype:'video/mp4'})=>db.query('insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)', ['workshop-media',r.object_path,JSON.stringify(metadata)]);
 const complete=async(r)=>db.query("update public.job_media set state='ready' where id=$1 returning state",[r.id]);
 const read=async()=> (await db.query('select * from public.job_media order by created_at,id')).rows;
 const r=request();
 await check('reservation pending, absent/invalid-size object cannot complete; retry unique and ready stable',async()=>{
  await insert(r);await assert.rejects(complete(r),/MEDIA_OBJECT_UNCONFIRMED/);
  await object(r,{mimetype:'video/mp4'});await assert.rejects(complete(r),/MEDIA_OBJECT_UNCONFIRMED/);
  await db.exec('reset role');await db.query('update storage.objects set metadata=$1 where name=$2',[JSON.stringify({size:100,mimetype:'video/mp4'}),r.object_path]);await asActor();
  assert.equal((await complete(r)).rows[0].state,'ready');assert.equal((await complete(r)).rows[0].state,'ready');await assert.rejects(insert(r));assert.equal((await read()).length,1);
 });
 await check('operator can reserve; other member cannot open pending bytes or complete; ready is shared',async()=>{
  await asActor(other);const item=request(op(),other);await insert(item);await object(item);
  await asActor();assert.equal((await db.query('select * from storage.objects where name=$1',[item.object_path])).rows.length,0);
  assert.equal((await complete(item)).rows.length,0);await asActor(other);await complete(item);await asActor();assert.equal((await db.query('select * from storage.objects where name=$1',[item.object_path])).rows.length,1);
 });
 await check('immutable metadata/no delete/no replace hold despite existing permissive Storage policies',async()=>{
  await assert.rejects(db.query('update public.job_media set object_path=$1 where id=$2',['bad',r.id]));await assert.rejects(db.exec('delete from public.job_media'));
  assert.equal((await db.query("update storage.objects set metadata='{}' where name=$1 returning id",[r.object_path])).rows.length,0);
  assert.equal((await db.query('delete from storage.objects where name=$1 returning id',[r.object_path])).rows.length,0);
  await assert.rejects(object({...r,object_path:`${biz}/${job}/${op()}.mp4`}));
 });
 await check('cross-tenant, spoofed creator, revoked profile/member and anonymous access blocked',async()=>{
  await assert.rejects(insert(request(op(),actor,biz2)));await assert.rejects(insert(request(op(),other)));
  await asActor(null,'anon');await assert.rejects(read());assert.equal((await db.query("select * from storage.objects where bucket_id='workshop-media'")).rows.length,0);
  await assert.rejects(object(r));await db.exec(`reset role;update public.business_members set is_active=false where user_id='${actor}'`);await asActor();assert.equal((await read()).length,0);assert.equal((await db.query("select * from storage.objects where bucket_id='workshop-media'")).rows.length,0);await assert.rejects(insert(request()));
  await db.exec(`reset role;update public.business_members set is_active=true where user_id='${actor}'`);await asActor();
 });
 await check('duration mandatory, type/size/dimensions/path constraints and twenty-entry bound',async()=>{
  for(const patch of [{duration_ms:null},{duration_ms:30001},{size_bytes:20971521},{width:3840},{mime:'image/jpeg'},{category:'vehicle'},{object_path:'wrong'}])await assert.rejects(insert({...request(),...patch}));
  while((await read()).length<20)await insert(request());await assert.rejects(insert(request()),/MEDIA_LIMIT/);
 });
 await check('reinstall fails transactionally and unrelated bucket policies remain usable',async()=>{
  await db.exec("reset role;insert into storage.buckets(id,name,public) values('existing','existing',true);set role postgres");await assert.rejects(db.exec(sql('14_fotos_videos.sql')),/do not reinstall/);await db.exec('rollback');await asActor();assert.equal((await read()).length,20);
  await asActor(null,'anon');await db.exec("insert into storage.objects(bucket_id,name,metadata) values('existing','unrelated','{}')");assert.equal((await db.query("select * from storage.objects where bucket_id='existing'")).rows.length,1);
 });
 console.log(`Passed ${passed} media SQL boundary checks; actual Storage service and native codecs not tested`);
}finally{await db.close();}
