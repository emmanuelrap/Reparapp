// Disposable PostgreSQL, modeled Auth fields. No Auth accounts, links or emails outside fixture.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
const {db,a,b,c,biz,biz2,op,asActor,call}=await createCatalogFixture();let count=0;
const sql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
const worker='00000000-0000-4000-8000-000000000031',other='00000000-0000-4000-8000-000000000032';let seq=0;
const token=()=>String(++seq).padStart(64,'a');
const invite=(email,secret=token())=>({business_id:biz,operation_key:op(),action:'invite',email,token:secret});
const read=()=>call('read_worker_team',{business_id:biz});const write=r=>call('write_worker_team',r);
let first,entry,accepted,acceptRequest,member;
try{
 await db.exec(`reset role;alter table auth.users add column email text;alter table auth.users add column email_confirmed_at timestamptz;alter table auth.users add column is_anonymous boolean default false;update auth.users set email=id::text||'@example.com',email_confirmed_at=now();insert into auth.users(id,email,email_confirmed_at) values('${worker}','worker@example.com',now()),('${other}','other@example.com',now());create schema storage authorization postgres;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
 for(const n of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql','23_aviso_terminacion.sql'])await db.exec(sql(n));
 const before=(await db.query("select nspacl::text as acl from pg_namespace where nspname='auth'")).rows[0].acl;
 await db.exec(sql('24_equipo_invitaciones.sql'));await asActor();
 await check('owner creates one invite, preserves exact receipt, no raw tokens in persisted tables/list',async()=>{
  first=invite('worker@example.com');entry=(await write(first)).data.entry;
  assert.deepEqual((await write(first)).data.entry,entry);assert.equal((await read()).invites.length,1);
  assert.equal(JSON.stringify(await read()).includes(first.token),false);
  await db.exec('reset role');const persisted=(await db.query('select row_to_json(i)::text as row from private.worker_invites i')).rows[0].row;assert.equal(persisted.includes(first.token),false);await asActor();
  await assert.rejects(write({...first,token:token()}),/IDEMPOTENCY_CONFLICT/);await assert.rejects(write(invite('worker@example.com')),/INVITE_EXISTS/);
 });
 await check('operator, anonymous and foreign owner cannot manage team or directly assign membership',async()=>{
  for(const id of [b,c]){await asActor(id);await assert.rejects(read(),/ACCESS_DENIED/);await assert.rejects(write(invite('someone@example.com')),/ACCESS_DENIED/);}
  await asActor(null,'anon');await assert.rejects(read(),/permission denied/);await asActor(worker);
  await assert.rejects(db.query("insert into public.business_members(business_id,user_id,role) values($1,$2,'owner')",[biz,worker]),/permission denied/);
  await assert.rejects(db.query('select * from private.worker_invites'),/permission denied/);await asActor();
 });
 await check('acceptance verifies actual confirmed Auth email, not JWT metadata; creates profile/operator once',async()=>{
  await asActor(other);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:other,email:'worker@example.com',user_metadata:{email_verified:true,role:'owner'}})]);
  await assert.rejects(call('inspect_worker_invite',{token:first.token}),/INVITE_UNAVAILABLE/);
  await asActor(worker);await db.exec(`reset role;update auth.users set email_confirmed_at=null where id='${worker}';`);await asActor(worker);
  await assert.rejects(call('inspect_worker_invite',{token:first.token}),/EMAIL_UNCONFIRMED/);
  await db.exec(`reset role;update auth.users set email_confirmed_at=now(),is_anonymous=true where id='${worker}';`);await asActor(worker);await assert.rejects(call('inspect_worker_invite',{token:first.token}),/EMAIL_UNCONFIRMED/);
  await db.exec(`reset role;update auth.users set is_anonymous=false where id='${worker}';`);await asActor(worker);
  const preview=await call('inspect_worker_invite',{token:first.token});assert.equal(preview.workshop_name,'A');assert.equal(preview.invite.email,'worker@example.com');
  acceptRequest={token:first.token,operation_key:op(),name:'Trabajador',username:'worker_test'};accepted=await call('accept_worker_invite',acceptRequest);member=accepted.data.member;
  assert.equal(member.role,'operator');assert.equal(member.is_active,true);assert.deepEqual((await call('accept_worker_invite',acceptRequest)).data,accepted.data);
  await assert.rejects(call('accept_worker_invite',{...acceptRequest,operation_key:op()}),/INVITE_ALREADY_ACCEPTED/);
  await assert.rejects(call('accept_worker_invite',{...acceptRequest,role:'owner'}),/VALIDATION_ERROR/);
  assert.equal((await db.query('select * from public.profiles')).rows.length,1);assert.equal((await db.query('select * from public.business_members where business_id=$1',[biz])).rows.length,1);
 });
 await check('deactivation revokes accepted link and operational access, preserves history and cannot remove owner',async()=>{
  const received=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Revisión'})).data;
  await asActor();const row=(await read()).members.find(m=>m.user_id===worker);assert.equal(row.name,'Trabajador');
  const revoke={business_id:biz,operation_key:op(),action:'deactivate',member_id:row.id,expected_version:row.version};member=(await write(revoke)).data.entry;assert.equal(member.is_active,false);assert.equal(member.version,2);assert.deepEqual((await write(revoke)).data.entry,member);
  const owner=(await read()).members.find(m=>m.user_id===a);await assert.rejects(write({...revoke,operation_key:op(),member_id:owner.id,expected_version:owner.version}),/ACCESS_DENIED|REFERENCE_UNAVAILABLE/);
  await asActor(worker);await assert.rejects(call('accept_worker_invite',acceptRequest),/INVITE_UNAVAILABLE/);assert.equal((await db.query('select * from public.jobs')).rows.length,0);await assert.rejects(call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Revisión'}),/ACCESS_DENIED/);
  await asActor();assert.equal((await db.query('select * from public.jobs where id=$1',[received.job_id])).rows.length,1);
 });
 await check('new invitation can reactivate operator with same profile, old link stays revoked',async()=>{
  const second=invite('worker@example.com');const created=await write(second);await asActor(worker);
  const r=await call('accept_worker_invite',{token:second.token,operation_key:op(),name:'Do not overwrite',username:'ignored_name'});
  assert.equal(r.data.member.id,member.id);assert.equal(r.data.member.version,3);assert.equal(r.data.member.name,'Trabajador');assert.equal(r.data.member.username,'worker_test');
  await assert.rejects(call('inspect_worker_invite',{token:first.token}),/INVITE_UNAVAILABLE/);assert.equal(r.data.invite.id,created.data.entry.id);await asActor();
 });
 await check('revoked, expired, stale versions and inactive issuer cannot grant access',async()=>{
  const third=invite('other@example.com');const i=(await write(third)).data.entry;
  await assert.rejects(write({business_id:biz,operation_key:op(),action:'revoke_invite',invite_id:i.id,expected_version:2}),/VERSION_CONFLICT/);
  await write({business_id:biz,operation_key:op(),action:'revoke_invite',invite_id:i.id,expected_version:1});await asActor(other);await assert.rejects(call('inspect_worker_invite',{token:third.token}),/INVITE_UNAVAILABLE/);await asActor();
  const expired=invite('other@example.com');const e=(await write(expired)).data.entry;await db.exec(`reset role;update private.worker_invites set expires_at=now()-interval '1 hour' where id='${e.id}'`);await asActor(other);await assert.rejects(call('inspect_worker_invite',{token:expired.token}),/INVITE_UNAVAILABLE/);await asActor();
  const inactive=invite('other@example.com');await write(inactive);await db.exec(`reset role;update public.business_members set is_active=false where user_id='${a}' and business_id='${biz}'`);await asActor(other);await assert.rejects(call('accept_worker_invite',{token:inactive.token,operation_key:op(),name:'Other',username:null}),/INVITE_UNAVAILABLE/);await db.exec(`reset role;update public.business_members set is_active=true where user_id='${a}' and business_id='${biz}'`);await asActor();
 });
 await check('validation/username conflict roll back profile, membership and invite; no Auth grants or delegation',async()=>{
  for(const pending of (await read()).invites.filter(i=>i.email==='other@example.com'&&i.state==='pending'))await write({business_id:biz,operation_key:op(),action:'revoke_invite',invite_id:pending.id,expected_version:pending.version});
  const fourth=invite('other@example.com');const i=(await write(fourth)).data.entry;await asActor(other);
  await assert.rejects(call('accept_worker_invite',{token:fourth.token,operation_key:op(),name:'Other',username:'worker_test'}),/USERNAME_TAKEN/);
  assert.equal((await call('inspect_worker_invite',{token:fourth.token})).invite.state,'pending');assert.equal((await db.query('select * from public.profiles')).rows.length,0);
  await assert.rejects(call('accept_worker_invite',{token:fourth.token,operation_key:op(),name:'',username:null}),/VALIDATION_ERROR/);
  await asActor();await assert.rejects(write(invite('UPPER@example.com')),/VALIDATION_ERROR/);await assert.rejects(write(invite('valid@example.com','not-a-token')),/VALIDATION_ERROR/);
  await db.exec('reset role');assert.equal((await db.query("select nspacl::text as acl from pg_namespace where nspname='auth'")).rows[0].acl,before);
  const boundary=(await db.query("select has_schema_privilege('work_tracking_team','auth','USAGE') as managed,has_function_privilege('authenticated','private.team_email()','EXECUTE') as helper,has_table_privilege('work_tracking_team','public.business_members','DELETE') as deletion,pg_has_role('postgres','work_tracking_team','SET') as delegation")).rows[0];assert.deepEqual(boundary,{managed:false,helper:false,deletion:false,delegation:false});
 });
 await check('changed Auth email invalidates stale claimed email; reinstall refuses without changing Auth grants',async()=>{
  await db.exec(`reset role;update auth.users set email='changed@example.com' where id='${worker}'`);await asActor(worker);
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:worker,email:'worker@example.com'})]);
  await assert.rejects(call('inspect_worker_invite',{token:first.token}),/INVITE_UNAVAILABLE/);
  await db.exec('reset role;set role postgres');await assert.rejects(db.exec(sql('24_equipo_invitaciones.sql')),/never reinstall/);await db.exec('rollback');
  const acl=(await db.query("select nspacl::text as acl from pg_namespace where nspname='auth'")).rows[0].acl;assert.equal(acl,before);
 });
 await check('missing installer Auth access rolls back before any team object or delegation',async()=>{
  const isolated=await createCatalogFixture();try{
   await isolated.db.exec(`reset role;alter table auth.users add column email text;alter table auth.users add column email_confirmed_at timestamptz;alter table auth.users add column is_anonymous boolean;set role postgres;create function public.read_completion_notice(jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;reset role;revoke usage on schema auth from postgres;set role postgres;`);
   await assert.rejects(isolated.db.exec(sql('24_equipo_invitaciones.sql')),/cannot verify own Auth identity/);await isolated.db.exec('rollback;reset role');
   const r=(await isolated.db.query("select to_regclass('private.worker_invites') as invites,exists(select 1 from pg_roles where rolname='work_tracking_team') as role,has_schema_privilege('postgres','auth','USAGE') as managed")).rows[0];assert.deepEqual(r,{invites:null,role:false,managed:false});
  }finally{await isolated.db.close();}
 });
 console.log(`${count} worker team SQL checks passed; disposable DB only.`);
}catch(e){console.error(e.message);process.exitCode=1;}finally{await db.close();}
