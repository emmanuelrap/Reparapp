// Disposable PostgreSQL only. Cloud/Auth/Storage APIs and messages are not executed.
import assert from 'node:assert/strict';
import {operationFixture,operationModules,operationSql} from './operation_bundle_fixture.mjs';
import {catalogQuery} from './operation_bundle_catalog.mjs';
const bundle=operationSql('19_24_operacion_unificada.sql');let passed=0;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const installer=async db=>db.exec('reset role;set role postgres;set search_path=pg_catalog');
const catalog=async db=>{await installer(db);return (await db.query(catalogQuery)).rows[0].catalog;};
const rows=async db=>{await db.exec('reset role');return (await db.query("select jsonb_build_object('profiles',(select jsonb_agg(p order by id) from public.profiles p),'members',(select jsonb_agg(m order by id) from public.business_members m),'jobs',(select jsonb_agg(j order by id) from public.jobs j),'items',(select jsonb_agg(i order by id) from public.job_items i),'events',(select jsonb_agg(e order by id) from public.job_events e),'receipts',(select jsonb_agg(r order by operation_key) from private.operation_receipts r)) value")).rows[0].value;};
try{
 for(let stage=0;stage<=6;stage++)await check('prefix SQL'+(18+stage)+': missing modules only, durable receipt and functional protected RPCs',async()=>{
  const f=await operationFixture(),{db,asActor,call,op,biz}=f;try{
   await installer(db);for(const n of operationModules.slice(0,stage))await db.exec(operationSql(n));
   await asActor();const request={business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente anterior'},vehicle:{mode:'new',description:'Auto anterior'},intake_reason:'Revisión'};
   const received=await call('receive_job',request);await installer(db);const authBefore=(await db.query("select nspacl::text as value from pg_namespace where nspname='auth'")).rows;
   const initial=await rows(db);await installer(db);const output=await db.exec(bundle);assert.deepEqual(output.at(-1).rows[0],{customer_records_ready:true,vehicle_photo_ready:true,workshop_settings_ready:true,communication_history_ready:true,completion_notice_ready:true,worker_team_ready:true});
   const after=await rows(db);assert.deepEqual(after.profiles,initial.profiles);assert.deepEqual(after.jobs,initial.jobs);assert.deepEqual(after.items,initial.items);assert.deepEqual(after.events,initial.events);assert.deepEqual(after.receipts,initial.receipts);assert.deepEqual(after.members.map(({team_version,...m})=>m),initial.members.map(({team_version,...m})=>m));
   await asActor();assert.deepEqual((await call('receive_job',request)).data,received.data);
   const edit={business_id:biz,operation_key:op(),kind:'customer',record_id:received.data.customer_id,expected_version:1,fields:{name:'Cliente actualizado',phone:null,address:null,internal_note:null}};const changed=await call('edit_customer_record',edit);assert.equal(changed.data.entry.version,2);
   assert.equal((await call('read_business_settings',{business_id:biz})).version,0);assert.equal((await call('read_worker_team',{business_id:biz})).members.length,2);
   const saved=await rows(db),definitions=await catalog(db);await db.exec(bundle);assert.deepEqual(await catalog(db),definitions);assert.deepEqual(await rows(db),saved);
   await installer(db);assert.deepEqual((await db.query("select nspacl::text as value from pg_namespace where nspname='auth'")).rows,authBefore);await asActor();assert.deepEqual((await call('edit_customer_record',edit)).data,changed.data);
  }finally{await db.close();}
 });
 await check('valid dependency subset without SQL20 installs only vehicle cover, not team/history again',async()=>{
  const {db}=await operationFixture();try{await installer(db);for(const n of operationModules.filter(n=>!n.startsWith('20_')))await db.exec(operationSql(n));const before=await catalog(db);await db.exec(bundle);const after=await catalog(db);for(const [key,value] of Object.entries(before))assert.deepEqual(after[key],value,key);assert.ok(after['table:private.vehicle_covers']);}finally{await db.close();}
 });
 await check('partial install, unknown RPC body/owner/settings, extra column, overload and privilege drift are refused',async()=>{
  const {db}=await operationFixture();try{
   await installer(db);await db.exec('create role work_tracking_records nologin');await assert.rejects(db.exec(bundle),/Unrecognized or partial SQL19/);await db.exec('rollback;drop role work_tracking_records');
   await db.exec(bundle);const before=await catalog(db);
   const variants=[
    ["alter function public.read_worker_team(jsonb) set search_path=public","alter function public.read_worker_team(jsonb) set search_path=''"],
    ["create or replace function public.inspect_worker_invite(p_request jsonb) returns jsonb language sql security definer set search_path='' as $$select '{}'::jsonb$$",null],
   ];
   // Each mutation is confined to a savepoint; failure rollback preserves the installed objects.
   for(const [mutation] of variants){await db.exec('begin;reset role');await db.exec(mutation);await db.exec('set role postgres');await assert.rejects(db.exec(bundle.replace(/^begin;\n/m,'').replace(/\ncommit;\n/,'\n')),/Unrecognized or partial/);await db.exec('rollback');assert.deepEqual(await catalog(db),before);}
   for(const mutation of ["alter function public.read_worker_team(jsonb) owner to postgres","alter table private.worker_invites add column unexpected text","create function public.read_worker_team(text) returns jsonb language sql as $$select '{}'::jsonb$$","grant select on private.worker_invites to authenticated","grant usage on schema auth to work_tracking_team","grant usage on schema auth to public","grant service_role to work_tracking_team","create policy unexpected on private.worker_invites using(true)","create role fixture_unexpected;grant execute on function private.team_email() to fixture_unexpected","create role fixture_unexpected;grant select on private.worker_invites to fixture_unexpected"]){
    await db.exec('begin;reset role');await db.exec(mutation);await db.exec('set role postgres');await assert.rejects(db.exec(bundle.replace(/^begin;\n/m,'').replace(/\ncommit;\n/,'\n')),/Unrecognized/);await db.exec('rollback');assert.deepEqual(await catalog(db),before);
   }
  }finally{await db.close();}
 });
 await check('failure in last module rolls back earlier installations and roles; missing Auth access is not broadened',async()=>{
  const {db}=await operationFixture();try{
   const before=await catalog(db);const bad=bundle.replace('if not 24=any(present) then',"if not 24=any(present) then raise exception 'fixture last stage failure';");assert.notEqual(bad,bundle);await assert.rejects(db.exec(bad),/fixture last stage failure/);await db.exec('rollback');assert.deepEqual(await catalog(db),before);
   await db.exec('reset role;revoke usage on schema auth from postgres');await installer(db);await assert.rejects(db.exec(bundle),/Installer cannot verify Auth identity/);await db.exec('rollback');assert.equal((await db.query("select exists(select 1 from pg_roles where rolname='work_tracking_records') value")).rows[0].value,false);assert.equal((await db.query("select has_schema_privilege('postgres','auth','USAGE') value")).rows[0].value,false);
  }finally{await db.close();}
 });
 await check('final ACL mismatch reports missing, extra, grant option and ordering metadata; transaction rolls back',async()=>{
  const {db}=await operationFixture();try{
   const before=await catalog(db),reportStart=bundle.lastIndexOf('execute $operation_catalog$');assert.ok(reportStart>0);
   const variants=[
    ['revoke select on public.jobs from work_tracking_completion;',d=>assert.ok(d.missing.some(x=>x.object==='public.jobs'&&x.privilege==='SELECT'))],
    ['grant update on public.jobs to work_tracking_completion;',d=>assert.ok(d.unexpected.some(x=>x.object==='public.jobs'&&x.privilege==='UPDATE'))],
    ['grant select on public.jobs to work_tracking_completion with grant option;',d=>{assert.ok(d.missing.some(x=>x.object==='public.jobs'&&!x.grantable));assert.ok(d.unexpected.some(x=>x.object==='public.jobs'&&x.grantable));}],
   ];
   for(const [mutation,verify] of variants){
    const changed=bundle.slice(0,reportStart)+`execute '${mutation}';\n `+bundle.slice(reportStart);
    await assert.rejects(db.exec(changed),e=>{assert.match(e.message,/Final operation bundle verification failed: grants:work_tracking_completion/);const d=JSON.parse(e.detail);assert.deepEqual(JSON.parse(e.message.split('[diagnostic-v2] ')[1]),d);assert.equal(d.fact,'grants:work_tracking_completion');assert.ok(d.server_version);assert.ok(d.collation);verify(d);return true;});
    await db.exec('rollback');assert.deepEqual(await catalog(db),before);
   }
   // Simulate a different ordering only, without changing grants or ignoring the gate.
   const reordered=bundle.slice(0,reportStart)+bundle.slice(reportStart).replace('order by g.entry::text collate "C"','order by g.entry::text collate "C" desc');
   await assert.rejects(db.exec(reordered),e=>{const d=JSON.parse(e.detail);assert.equal(d.expected_count,d.actual_count);assert.deepEqual(d.missing,[]);assert.deepEqual(d.unexpected,[]);return true;});
   await db.exec('rollback');assert.deepEqual(await catalog(db),before);
  }finally{await db.close();}
 });
 await check('ACL catalog uses C byte order even when its input has en_US locale',async()=>{
  const {db}=await operationFixture();try{
   await installer(db);await db.exec(bundle);const baseline=await catalog(db);
   const regional=catalogQuery.replace('g.entry::text collate "C"','(g.entry::text collate "en_US.utf8") collate "C"');assert.notEqual(regional,catalogQuery);
   assert.deepEqual((await db.query(regional)).rows[0].catalog,baseline);
   for(const [key,value] of Object.entries(baseline).filter(([k])=>k.startsWith('grants:'))){
    const entries=(await db.query('select value::text as key from jsonb_array_elements($1::jsonb)',[JSON.stringify(value)])).rows.map(r=>r.key);
    assert.deepEqual(entries,[...entries].sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b))),key);
   }
   assert.equal(baseline['grants:work_tracking_completion'].length,27);
   await db.exec(bundle);assert.deepEqual(await catalog(db),baseline);
  }finally{await db.close();}
 });
 await check('NOT NULL uses column facts across PostgreSQL 17/18; changed nullability and CHECK are refused',async()=>{
  const {db}=await operationFixture();try{
   await installer(db);await db.exec(bundle);const baseline=await catalog(db);
   assert.ok((await db.query("select count(*)::int as count from pg_constraint where conrelid='private.team_events'::regclass and contype='n'")).rows[0].count>0);
   assert.equal(baseline['column:private.team_events.action'].null,false);
   assert.ok(!Object.entries(baseline).some(([k,v])=>k.startsWith('constraint:')&&v.definition.startsWith('NOT NULL')));
   const inline=bundle.replace(/^begin;\n/m,'').replace(/\ncommit;\n/,'\n');
   for(const mutation of ["alter table private.team_events alter column action drop not null","alter table private.team_events add constraint fixture_extra_check check (action <> 'unexpected')"]){
    await db.exec('begin;reset role');await db.exec(mutation);await db.exec('set role postgres');await assert.rejects(db.exec(inline),/Unrecognized/);await db.exec('rollback');assert.deepEqual(await catalog(db),baseline);
   }
   await db.exec(bundle);assert.deepEqual(await catalog(db),baseline);
  }finally{await db.close();}
 });
 console.log(`${passed} operation bundle scenarios passed. Remote Supabase/Android not executed.`);
}catch(e){console.error('FAIL '+e.message+' '+(e.where??''));process.exitCode=1;}
