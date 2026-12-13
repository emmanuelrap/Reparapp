// Disposable PGlite SQL + production adapters/journals; NOT live Supabase/browser.
// PGlite queues one connection: competing requests prove optimistic-version outcomes,
// not multi-connection lock contention. Transport failures are injected at the port.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
import {JobEstimates,EstimateJournal} from '../../apps/mobile/src/data/job-estimates.ts';
import {WarrantyClaims,ClaimJournal} from '../../apps/mobile/src/data/warranty-claims.ts';
import {ClaimInterventions,InterventionJournal} from '../../apps/mobile/src/data/claim-interventions.ts';
import {MaterialReplacements,ReplacementJournal} from '../../apps/mobile/src/data/material-replacements.ts';

const f=await createCatalogFixture();
let passed=0,cut=null;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const values=new Map();
const storage={getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{values.set(k,v);},removeItem:async k=>{values.delete(k);}};
// An error returned by SQL is distinct from a thrown transport exception.
const port={rpc:async(name,r)=>{
 if(cut==='before'){cut=null;throw new TypeError('Synthetic disconnected transport');}
 let result;try{result=await f.call(name,r);}catch(e){return {data:null,error:{code:e.code,message:e.message}};}
 if(cut==='after'){cut=null;throw new TypeError('Synthetic lost response after commit');}
 return {data:result,error:null};
}};
const actor=async()=>f.a;
const oneWinner=results=>{
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const failed=results.find(r=>r.status==='rejected');
 assert.match(`${failed.reason.code??''} ${failed.reason.message??''}`,/VERSION_CONFLICT|INVALID_TRANSITION/);
};
try{
 await f.db.exec('reset role;set role postgres');
 for(const name of ['27_reclamaciones_garantia.sql','28_intervencion_garantia.sql','29_avisos_reemplazos.sql','30_presupuestos_resumen_exportacion.sql'])
  await f.db.exec(readFileSync(new URL('../'+name,import.meta.url),'utf8'));
 await f.asActor(f.a);
 const job=(await f.call('receive_job',{business_id:f.biz,operation_key:f.op(),customer:{mode:'new',name:'Cliente ficticio recuperación'},vehicle:{mode:'new',description:'Equipo ficticio'},intake_reason:'Verificación aislada'})).data.job_id;
 const scope={actorId:f.a,businessId:f.biz,jobId:job};
 const material=(await f.call('add_job_item',{business_id:f.biz,job_id:job,operation_key:f.op(),kind:'material',name:'Pieza ficticia',quantity_milli:1000,unit:'pieza',unit_price_cents:10000,save_template:false,material_status:'pending',supplied_by:'workshop',purchased_on:'2026-10-01',warranty_months:3})).data.item_id;
 const version=async()=>(await f.db.query('select version from public.jobs where id=$1',[job])).rows[0].version;
 const estimates=new JobEstimates(port,actor),claims=new WarrantyClaims(port,actor);
 const interventions=new ClaimInterventions(port,actor),replacements=new MaterialReplacements(port,actor);
 let estimate,claim,link;

 await check('estimate offline before dispatch and lost response preserve exact intent; replay creates one version',async()=>{
  const r={business_id:f.biz,job_id:job,operation_key:f.op(),expected_job_version:await version(),action:'issue',services:null,lines:[{item_id:material,item_version:1}],estimate_id:null,status:null,channel:null,note:null};
  const journal=new EstimateJournal(storage);await journal.save(scope,r);
  cut='before';await assert.rejects(estimates.write(scope,r),{code:'REMOTE_ERROR'});
  assert.equal((await estimates.read(scope)).length,0);
  assert.deepEqual(await new EstimateJournal(storage).read(scope),r);
  cut='after';await assert.rejects(estimates.write(scope,r),{code:'REMOTE_ERROR'});
  assert.equal((await estimates.read(scope)).length,1);
  await assert.rejects(journal.save(scope,{...r,operation_key:f.op()}),{code:'STORAGE_ERROR'});
  const restored=new EstimateJournal(storage);estimate=await estimates.write(scope,await restored.read(scope));
  assert.equal((await f.call('write_job_estimate',r)).replayed,true);
  assert.equal((await estimates.read(scope)).length,1);
  await restored.clear(scope,r.operation_key);assert.equal(await restored.read(scope),null);
 });

 await check('competing budget responses retain exactly one answer and the immutable amount',async()=>{
  const base={business_id:f.biz,job_id:job,expected_job_version:await version(),action:'respond',services:null,lines:null,estimate_id:estimate.estimate_id,channel:'in_person',note:null};
  oneWinner(await Promise.allSettled([
   estimates.write(scope,{...base,operation_key:f.op(),status:'accepted'}),
   estimates.write(scope,{...base,operation_key:f.op(),status:'rejected'}),
  ]));
  const entries=await estimates.read(scope);assert.equal(entries.length,1);
  assert.equal(entries[0].response.status,'accepted');assert.equal(entries[0].total_cents,10000);
 });

 await check('claim lost response survives journal reconstruction and cannot duplicate intake or event',async()=>{
  const r={business_id:f.biz,job_id:job,operation_key:f.op(),action:'create',claim_id:null,item_id:material,expected_version:null,problem:'Falla ficticia de recuperación',status:'received',resolution:null};
  const journal=new ClaimJournal(storage);await journal.save(scope,r);cut='after';
  await assert.rejects(claims.write(scope,r),{code:'REMOTE_ERROR'});
  const restored=new ClaimJournal(storage);assert.deepEqual(await restored.read(scope),r);
  claim=await claims.write(scope,await restored.read(scope));
  assert.equal((await f.call('write_warranty_claim',r)).replayed,true);
  assert.equal((await claims.read(scope)).length,1);
  await restored.clear(scope,r.operation_key);
 });

 await check('competing claim transitions reject stale evaluation; event lineage remains one per version',async()=>{
  const base={business_id:f.biz,job_id:job,action:'transition',claim_id:claim.id,item_id:null,expected_version:1,problem:null};
  oneWinner(await Promise.allSettled([
   claims.write(scope,{...base,operation_key:f.op(),status:'reviewing',resolution:null}),
   claims.write(scope,{...base,operation_key:f.op(),status:'resolved',resolution:'Evaluación ficticia obsoleta'}),
  ]));
  claim=(await claims.read(scope))[0];assert.equal(claim.status,'reviewing');assert.equal(claim.resolution,null);
  await f.db.exec('reset role');
  assert.deepEqual((await f.db.query('select version from private.warranty_claim_events where claim_id=$1 order by version',[claim.id])).rows.map(r=>r.version),[1,2]);
  await f.asActor(f.a);
 });

 await check('intervention lost response yields one related job; exact parallel retries reuse its receipt',async()=>{
  const r={business_id:f.biz,job_id:job,claim_id:claim.id,expected_version:claim.version,operation_key:f.op()};
  const journal=new InterventionJournal(storage);await journal.save(scope,r);cut='after';
  await assert.rejects(interventions.create(scope,r),{code:'REMOTE_ERROR'});
  const restored=new InterventionJournal(storage);assert.deepEqual(await restored.read(scope),r);
  const results=await Promise.all([interventions.create(scope,r),interventions.create(scope,r)]);
  assert.deepEqual(results[0],results[1]);link=results[0];
  assert.equal((await interventions.read(scope)).length,1);
  await assert.rejects(interventions.create(scope,{...r,operation_key:f.op()}),{code:'INTERVENTION_EXISTS'});
  await restored.clear(scope,r.operation_key);
  assert.equal((await f.db.query('select count(*)::int as n from public.jobs where business_id=$1',[f.biz])).rows[0].n,2);
 });

 await check('replacement lost response preserves exact relation; simultaneous retries create one link',async()=>{
  const next=(await f.call('add_job_item',{business_id:f.biz,job_id:link.job_id,operation_key:f.op(),kind:'material',name:'Reemplazo ficticio',quantity_milli:1000,unit:'pieza',unit_price_cents:0,save_template:false,supplied_by:'workshop',material_status:'pending'})).data.item_id;
  const nextScope={...scope,jobId:link.job_id},r={business_id:f.biz,job_id:link.job_id,claim_id:claim.id,item_id:next,operation_key:f.op()};
  const journal=new ReplacementJournal(storage);await journal.save(nextScope,r);cut='after';
  await assert.rejects(replacements.link(nextScope,r),{code:'REMOTE_ERROR'});
  const restored=new ReplacementJournal(storage);assert.deepEqual(await restored.read(nextScope),r);
  const results=await Promise.all([replacements.link(nextScope,r),replacements.link(nextScope,r)]);
  assert.deepEqual(results[0],results[1]);assert.equal((await replacements.read(nextScope)).length,1);
  await restored.clear(nextScope,r.operation_key);
 });

 await check('competing material edits from same snapshot cannot overwrite the first winner',async()=>{
  const before=(await f.db.query('select to_jsonb(i) as r from public.job_items i where id=$1',[material])).rows[0].r;
  const keys=['name','description','note','quantity_milli','unit','unit_price_cents','purchase_cost_cents','supplied_by','material_status','store_name','purchased_on','warranty_months','warranty_coverage','warranty_exclusions'];
  const base={business_id:f.biz,job_id:job,item_id:material,expected_item_version:before.item_version,...Object.fromEntries(keys.map(k=>[k,before[k]]))};
  oneWinner(await Promise.allSettled([
   f.call('edit_job_material',{...base,operation_key:f.op(),unit_price_cents:9000}),
   f.call('edit_job_material',{...base,operation_key:f.op(),unit_price_cents:8000}),
  ]));
  const after=(await f.db.query('select item_version,unit_price_cents from public.job_items where id=$1',[material])).rows[0];
  assert.equal(after.item_version,2);assert.equal(after.unit_price_cents,9000);
  assert.equal((await estimates.read(scope))[0].total_cents,10000);
  assert.equal((await f.call('read_job_payments',{business_id:f.biz,job_id:job})).entries.length,0);
  assert.equal(values.size,0);
 });
 console.log(`${passed} isolated recovery/competing-request checks passed`);
}catch(e){console.error('FAIL '+e.message);process.exitCode=1;}finally{await f.db.close();}
