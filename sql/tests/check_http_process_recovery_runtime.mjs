// Local HTTP socket loss + a genuinely new Node process; not browser/PostgREST.
// File-backed KeyValueStorage tests the production journal contract, not AsyncStorage.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,unlink,readdir,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
import {JobEstimates,EstimateJournal} from '../../apps/mobile/src/data/job-estimates.ts';
import {WarrantyClaims,ClaimJournal} from '../../apps/mobile/src/data/warranty-claims.ts';
import {ClaimInterventions,InterventionJournal} from '../../apps/mobile/src/data/claim-interventions.ts';
import {MaterialReplacements,ReplacementJournal} from '../../apps/mobile/src/data/material-replacements.ts';

const operations={
 estimate:{Service:JobEstimates,Journal:EstimateJournal,method:'write',rpc:'write_job_estimate'},
 claim:{Service:WarrantyClaims,Journal:ClaimJournal,method:'write',rpc:'write_warranty_claim'},
 intervention:{Service:ClaimInterventions,Journal:InterventionJournal,method:'create',rpc:'create_claim_intervention'},
 replacement:{Service:MaterialReplacements,Journal:ReplacementJournal,method:'link',rpc:'link_material_replacement'},
};
const writeRpcs=new Set(Object.values(operations).map(v=>v.rpc));
const readRpcs=new Set(['read_job_estimates','read_warranty_claims','read_claim_interventions','read_material_replacements']);

const fileStorage=directory=>({
 async getItem(key){try{return await readFile(join(directory,encodeURIComponent(key)), 'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}},
 async setItem(key,value){await writeFile(join(directory,encodeURIComponent(key)),value,'utf8');},
 async removeItem(key){try{await unlink(join(directory,encodeURIComponent(key)));}catch(e){if(e.code!=='ENOENT')throw e;}},
});
const httpPort=url=>({rpc:async(name,request)=>{
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,request})});
 if(!response.ok)throw Error('Local fixture HTTP failure');
 return response.json();
}});

// Child processes inherit tsx's existing loader, but not their parent's objects/Map.
if(process.argv[2]==='child'){
 await (async()=>{
 const [directory,url,mode]=process.argv.slice(3);
 const {kind,scope,request}=JSON.parse(await readFile(join(directory,'context.json'),'utf8'));
 const {Service,Journal,method}=operations[kind];
 const journal=new Journal(fileStorage(directory));
 const service=new Service(httpPort(url),async()=>scope.actorId);
 if(mode==='persist'){
  await journal.save(scope,request);
  // Abrupt application-process loss after durable intent, before dispatch.
  process.exit(0);
 }
 const restored=await journal.read(scope);assert.deepEqual(restored,request);
 if(mode==='lost'){
  await assert.rejects(service[method](scope,restored),{code:'REMOTE_ERROR'});
  assert.deepEqual(await journal.read(scope),request);
  return; // End the process without clearing an unknown-result journal.
 }
 if(mode==='retry'){
  // Unknown outcomes freeze the exact operation; another identity cannot send it.
  const otherActor='00000000-0000-4000-8000-000000000012';
  await assert.rejects(journal.save(scope,{...restored,operation_key:otherActor}),{code:'STORAGE_ERROR'});
  await assert.rejects(journal.clear(scope,otherActor),{code:'STORAGE_ERROR'});
  assert.equal(await journal.read({...scope,actorId:otherActor}),null);
  const changedIdentity=new Service(httpPort(url),async()=>otherActor);
  await assert.rejects(changedIdentity[method](scope,restored),{code:'ACCESS_DENIED'});
  assert.deepEqual(await journal.read(scope),restored);
  const result=await service[method](scope,restored);
  const entries=await service.read(scope);
  assert.equal(entries.length,1);
  if(kind==='estimate'){
   assert.equal(entries[0].id,result.estimate_id);assert.equal(entries[0].total_cents,12300);
  }else assert.deepEqual(entries[0],result);
  await journal.clear(scope,request.operation_key);assert.equal(await journal.read(scope),null);
  return;
 }
 throw Error('Unknown fixture child mode');
 })();
}else{
 const directory=await mkdtemp(join(tmpdir(),'operation-recovery-'));
 const f=await createCatalogFixture();
 let server,cut=null,passed=0,cutsBefore=0,cutsAfter=0;
 const writes=[];
 const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
 try{
  await f.db.exec('reset role;set role postgres');
  for(const sql of ['27_reclamaciones_garantia.sql','28_intervencion_garantia.sql','29_avisos_reemplazos.sql','30_presupuestos_resumen_exportacion.sql'])
   await f.db.exec(readFileSync(new URL('../'+sql,import.meta.url),'utf8'));
  await f.asActor(f.a);
  const job=(await f.call('receive_job',{business_id:f.biz,operation_key:f.op(),customer:{mode:'new',name:'Cliente ficticio HTTP'},vehicle:{mode:'new',description:'Equipo ficticio HTTP'},intake_reason:'Recuperación aislada de proceso'})).data.job_id;
  const item=(await f.call('add_job_item',{business_id:f.biz,job_id:job,operation_key:f.op(),kind:'material',name:'Pieza ficticia HTTP',quantity_milli:1000,unit:'pieza',unit_price_cents:12300,save_template:false,supplied_by:'workshop',material_status:'pending'})).data.item_id;
  const scope={actorId:f.a,businessId:f.biz,jobId:job};
  const version=(await f.db.query('select version from public.jobs where id=$1',[job])).rows[0].version;
  const request={business_id:f.biz,job_id:job,operation_key:f.op(),expected_job_version:version,action:'issue',services:null,lines:[{item_id:item,item_version:1}],estimate_id:null,status:null,channel:null,note:null};
  server=createServer(async(req,res)=>{
   try{
    let body='';for await(const chunk of req)body+=chunk;
    const {name,request:payload}=JSON.parse(body);
    assert.ok(writeRpcs.has(name)||readRpcs.has(name));
    if(writeRpcs.has(name)&&cut==='before'){
     cut=null;cutsBefore++;req.socket.destroy();return;
    }
    let envelope;
    try{envelope={data:await f.call(name,payload),error:null};}
    catch(e){envelope={data:null,error:{code:e.code,message:e.message}};}
    if(writeRpcs.has(name))writes.push({name,request:payload,envelope});
    if(writeRpcs.has(name)&&cut==='after'){
     cut=null;cutsAfter++;req.socket.destroy();return;
    }
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(envelope));
   }catch{res.writeHead(500);res.end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url=`http://127.0.0.1:${server.address().port}/rpc`;
  const child=mode=>new Promise((resolve,reject)=>{
   const p=spawn(process.execPath,[...process.execArgv,fileURLToPath(import.meta.url),'child',directory,url,mode],{stdio:['ignore','pipe','pipe'],windowsHide:true});
   let errors='';p.stderr.on('data',v=>{errors+=v;});
   const timeout=setTimeout(()=>{p.kill();reject(Error('Fixture child timed out'));},30000);
   p.once('error',e=>{clearTimeout(timeout);reject(e);});
   p.once('exit',code=>{clearTimeout(timeout);code===0?resolve():reject(Error(`Fixture child failed (${code}): ${errors}`));});
  });
  const recover=async(kind,scope,request)=>{
   await writeFile(join(directory,'context.json'),JSON.stringify({kind,scope,request}),'utf8');
   const {Service,Journal,rpc}=operations[kind];
   const service=new Service(httpPort(url),async()=>f.a);
   const initialWrites=writes.length,beforeCount=cutsBefore,afterCount=cutsAfter;
   await check(`${kind}: HTTP socket closes before SQL; no write and persisted intent survives`,async()=>{
   await child('persist');cut='before';await child('lost');
   assert.equal(cutsBefore,beforeCount+1);assert.equal(writes.length,initialWrites);assert.equal((await service.read(scope)).length,0);
   assert.deepEqual(await new Journal(fileStorage(directory)).read(scope),request);
  });
   await check(`${kind}: socket closes after SQL commit; unknown result survives process exit`,async()=>{
   cut='after';await child('lost');assert.equal(cutsAfter,afterCount+1);assert.equal(writes.length,initialWrites+1);
   assert.equal(writes[initialWrites].envelope.data.replayed,false);assert.equal((await service.read(scope)).length,1);
   assert.deepEqual(await new Journal(fileStorage(directory)).read(scope),request);
  });
   await check(`${kind}: new process retries exact intent; identity/clear guards and one confirmed replay`,async()=>{
   await child('retry');assert.equal(writes.length,initialWrites+2);
   const [first,replay]=writes.slice(initialWrites);
   assert.equal(first.name,rpc);assert.equal(replay.name,rpc);
   assert.deepEqual(first.request,replay.request);assert.equal(replay.envelope.data.replayed,true);
   assert.deepEqual(first.envelope.data.data,replay.envelope.data.data);
   assert.equal((await service.read(scope)).length,1);assert.equal(await new Journal(fileStorage(directory)).read(scope),null);
   assert.deepEqual(await readdir(directory),['context.json']);
  });
   return writes[initialWrites].envelope.data.data;
  };
  await recover('estimate',scope,request);
  const claim=await recover('claim',scope,{business_id:f.biz,job_id:job,operation_key:f.op(),action:'create',claim_id:null,item_id:item,expected_version:null,problem:'Falla ficticia HTTP',status:'received',resolution:null});
  const link=await recover('intervention',scope,{business_id:f.biz,job_id:job,claim_id:claim.id,expected_version:claim.version,operation_key:f.op()});
  const replacement=(await f.call('add_job_item',{business_id:f.biz,job_id:link.job_id,operation_key:f.op(),kind:'material',name:'Pieza nueva ficticia HTTP',quantity_milli:1000,unit:'pieza',unit_price_cents:0,save_template:false,supplied_by:'workshop',material_status:'pending',purchased_on:'2026-10-12',warranty_months:4})).data.item_id;
  await recover('replacement',{...scope,jobId:link.job_id},{business_id:f.biz,job_id:link.job_id,claim_id:claim.id,item_id:replacement,operation_key:f.op()});
  await check('recovery does not copy items/payments or mutate source claim/version; one audit event',async()=>{
   assert.equal((await f.db.query('select count(*)::int as n from public.jobs where business_id=$1',[f.biz])).rows[0].n,2);
   assert.equal((await f.db.query('select count(*)::int as n from public.job_items where job_id=$1',[link.job_id])).rows[0].n,1);
   assert.equal((await f.call('read_job_payments',{business_id:f.biz,job_id:job})).entries.length,0);
   assert.equal((await f.call('read_job_payments',{business_id:f.biz,job_id:link.job_id})).entries.length,0);
   const current=(await f.call('read_warranty_claims',{business_id:f.biz,job_id:job})).entries[0];
   assert.equal(current.version,1);assert.equal(current.status,'received');
   await f.db.exec('reset role');
   assert.equal((await f.db.query('select count(*)::int as n from private.warranty_claim_events where claim_id=$1',[claim.id])).rows[0].n,1);
   await f.asActor(f.a);
  });
  console.log(`${passed} local HTTP/process recovery checks passed`);
 }catch(e){console.error('FAIL '+e.message);process.exitCode=1;}
 finally{
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await f.db.close();
  // mkdtemp creates this dedicated fixture directory; no user/project files inside.
  assert.equal(dirname(resolve(directory)),resolve(tmpdir()));
  assert.ok(basename(directory).startsWith('operation-recovery-'));
  await rm(directory,{recursive:true,force:true});
 }
}
