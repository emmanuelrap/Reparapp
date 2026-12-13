const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {SetupJournal}=require('../data/business-setup.ts');
const {normalizeLocationRequest}=require('../domain/business-locations.ts');
test('location retries the same persisted intent after an uncertain local write',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');const tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
 const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actor='00000000-0000-4000-8000-000000000001',operation='00000000-0000-4000-8000-000000000002';
 const request={business_id:actor,operation_key:operation,action:'create',name:'Local',timezone:'America/Mexico_City',sector:'mobile'};
 let raw=null,first=true,pending=null,receipt=null,remote=0,sent=null;
 const storage={async getItem(){return raw},async setItem(k,v){raw=v;if(first){first=false;throw Error('lost acknowledgement')}},async removeItem(){raw=null}};
 const journal=new SetupJournal(storage,normalizeLocationRequest,'fixture');
 const invoke=async()=>{
  const deps={guard:{current:false},readState:{current:{loading:false,error:"",data:null}},lifecycleReadState:{current:{loading:false,error:"",data:null}},snapshot:{},resource:{loading:false,error:'',retry(){}},setBusy(){},setError(){},setField(){},setConfirm(){},setLifecycleConfirm(){},intention:pending,normalizeLocationRequest,scope:{actorId:actor,businessId:actor},randomUUID:()=>operation,name:request.name,zone:request.timezone,kind:request.sector,receipt,journal,alive:{current:true},setPending(v){pending=v},service:{async write(s,r){remote++;sent=r;return {action:'create',operation_key:r.operation_key}}},setReceipt(v){receipt=v},lifecycle:{retry(){}},ItemError:class extends Error{},setValidationAttempt(){},setCreateOpen(){},locationError:()=> 'error'};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))();
 };
 await invoke();assert.deepEqual(pending,request);assert.deepEqual(await journal.read(actor,actor),request);assert.equal(remote,0);
 await invoke();assert.equal(remote,1);assert.deepEqual(sent,request);assert.equal(pending,null);assert.equal(await journal.read(actor,actor),null);assert.equal(receipt.operation_key,operation);
});
