const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {SetupJournal,BusinessSetupService}=require('../data/business-setup.ts');const {normalizeOwnerSetup,normalizeSectorChange}=require('../domain/business-setup.ts');const {ItemError}=require('../domain/job-items.ts');
function callback(file){const source=fs.readFileSync(path.join(__dirname,file),'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let fn;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))fn=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(fn);return ts.transpileModule(`return ${fn.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText}
test('owner and sector retry the same local request after an uncertain preparation',async()=>{
 for(const kind of ['owner','sector']){
  const actor='00000000-0000-4000-8000-000000000001',key='00000000-0000-4000-8000-000000000002';
  const request=kind==='owner'?{operation_key:key,name:'Nombre',username:null,business_name:'Local',sector:'mobile',timezone:'America/Mexico_City',contact_phone:null}:{operation_key:key,business_id:actor,expected_version:2,sector:'mobile'};
  let raw=null,first=true,pending=null,remote=0,sent=null,done=0;
  const storage={async getItem(){return raw},async setItem(k,v){raw=v;if(first){first=false;throw Error('lost acknowledgement')}},async removeItem(){raw=null}};
  const journal=new SetupJournal(storage,kind==='owner'?normalizeOwnerSetup:normalizeSectorChange,'fixture');
  const invoke=async()=>{
   const deps={lock:{current:false},ready:true,setBusy(){},setError(){},setField(){},pending,normalizeOwnerSetup,randomUUID:()=>key,name:'Nombre',username:'',businessName:'Local',sector:'mobile',timezone:'America/Mexico_City',phone:'',journal,actorId:actor,businessId:actor,r:{data:{version:2},retry(){}},value:'mobile',setPending(v){pending=v},setValue(){},setName(){},setUsername(){},setBusinessName(){},setSector(){},setTimezone(){},setPhone(){},service:{async complete(a,r){remote++;sent=r},async change(a,r){remote++;sent=r}},onDone(){done++},onSaved(){done++},setContactPending(){},setValidationAttempt(){},ItemError,setupError:()=> 'error'};
   await new Function(...Object.keys(deps),callback(kind==='owner'?'OwnerSetupScreen.tsx':'BusinessSectorPanel.tsx'))(...Object.values(deps))();
  };
  await invoke();assert.deepEqual(pending,request);assert.deepEqual(await journal.read(actor,kind==='owner'?'':actor),request);assert.equal(remote,0);
  await invoke();assert.equal(remote,1);assert.deepEqual(sent,request);assert.equal(await journal.read(actor,kind==='owner'?'':actor),null);assert.equal(done,1);
 }
});
test('owner preserves and retries its intent when a different session receives a rejection',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',biz='00000000-0000-4000-8000-000000000002',key='00000000-0000-4000-8000-000000000003';
 let current=actor,pending=null,raw=null,attempts=0,done=0;const requests=[];
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const journal=new SetupJournal(storage,normalizeOwnerSetup,'fixture');
 const service=new BusinessSetupService({async read(){return {data:null,error:null}},async rpc(name,request){
  requests.push(request);if(++attempts===1){current=biz;return {data:null,error:{code:'P0001',message:'USERNAME_TAKEN'}};}
  return {data:{ok:true,replayed:true,data:{business_id:biz,actor_id:actor,sector:'mobile'}},error:null};
 }},async()=>current);
 const invoke=async()=>{const deps={lock:{current:false},ready:true,setBusy(){},setError(){},setField(){},pending,normalizeOwnerSetup,randomUUID:()=>key,name:'Nombre',username:'usuario',businessName:'Local',sector:'mobile',timezone:'America/Mexico_City',phone:'',journal,actorId:actor,setPending(v){pending=v},service,onDone(){done++},setContactPending(){},setValidationAttempt(){},ItemError,setupError:()=> 'error'};
  await new Function(...Object.keys(deps),callback('OwnerSetupScreen.tsx'))(...Object.values(deps))();};
 await invoke();assert.ok(pending);assert.deepEqual(await journal.read(actor),pending);assert.equal(done,0);
 current=actor;await invoke();assert.equal(attempts,2);assert.deepEqual(requests[0],requests[1]);assert.equal(await journal.read(actor),null);assert.equal(done,1);
});
test('sector retains the same intent when the account changes after submission',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',biz='00000000-0000-4000-8000-000000000002',key='00000000-0000-4000-8000-000000000003';
 let current=actor,pending=null,raw=null,attempts=0,done=0;const requests=[];
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const journal=new SetupJournal(storage,normalizeSectorChange,'fixture');
 const service=new BusinessSetupService({async read(){return {data:null,error:null}},async rpc(name,request){requests.push(request);
  if(++attempts===1){current=biz;return {data:null,error:{code:'P0001',message:'ACCESS_DENIED'}};}
  return {data:{ok:true,replayed:true,data:{business_id:biz,sector:'mobile',version:3}},error:null};
 }},async()=>current);
 const invoke=async()=>{const deps={lock:{current:false},r:{data:{version:2},retry(){}},value:'mobile',setBusy(){},setError(){},pending,businessId:biz,actorId:actor,randomUUID:()=>key,journal,setPending(v){pending=v},setValue(){},setReady(){},refreshAfterRecovery:{current:false},service,onSaved(){done++},ItemError,setupError:()=> 'error'};
  await new Function(...Object.keys(deps),callback('BusinessSectorPanel.tsx'))(...Object.values(deps))();};
 await invoke();assert.ok(pending);assert.deepEqual(await journal.read(actor,biz),pending);assert.equal(done,0);
 current=actor;await invoke();assert.equal(attempts,2);assert.deepEqual(requests[0],requests[1]);assert.equal(await journal.read(actor,biz),null);assert.equal(done,1);
});
