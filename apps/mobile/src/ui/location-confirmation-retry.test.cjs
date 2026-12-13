const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');const {SetupJournal}=require('../data/business-setup.ts');const {normalizeLocationRequest}=require('../domain/business-locations.ts');const {ItemError}=require('../domain/job-items.ts');
test('confirmed location receipt hides the previous capacity and location lists',()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');
 assert.match(source,/\{!receipt\?<Section title="Capacidad del plan" tone="summary">/);
 assert.match(source,/\{!receipt\?<><Section title="Locales incluidos">/);
 assert.match(source,/<Section title="Cerrar o reabrir locales"[\s\S]*?<\/Section><\/>:null\}/);
 assert.ok(source.indexOf('{receipt?<Section title="Local confirmado">')<source.indexOf('{snapshot?<>'));
});
test('location confirmation retries a failed local clear without sending again',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessLocationsScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actor='00000000-0000-4000-8000-000000000001',key='00000000-0000-4000-8000-000000000002',request={business_id:actor,operation_key:key,action:'create',name:'Local',timezone:'America/Mexico_City',sector:'mobile'};
 let raw=null,first=true,pending=null,receipt=null,remote=0,error='';
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null;if(first){first=false;throw Error('lost acknowledgement')}}};const journal=new SetupJournal(storage,normalizeLocationRequest,'fixture');
 const invoke=async()=>{const deps={guard:{current:false},readState:{current:{loading:false,error:"",data:null}},lifecycleReadState:{current:{loading:false,error:"",data:null}},snapshot:{},resource:{loading:false,error:'',retry(){}},setBusy(){},setError(v){error=v},setField(){},setConfirm(){},setLifecycleConfirm(){},intention:pending,normalizeLocationRequest,scope:{actorId:actor,businessId:actor},randomUUID:()=>key,name:request.name,zone:request.timezone,kind:request.sector,receipt,journal,alive:{current:true},setPending(v){pending=v},service:{async write(s,r){remote++;return {action:r.action,operation_key:r.operation_key}}},setReceipt(v){receipt=v},lifecycle:{retry(){}},ItemError,setValidationAttempt(){},setCreateOpen(){},locationError:()=> 'error'};await new Function(...Object.keys(deps),js)(...Object.values(deps))()};
 await invoke();assert.equal(remote,1);assert.equal(receipt.operation_key,key);assert.deepEqual(pending,request);assert.match(error,/ya se confirmó.*confirmación local/);assert.equal(await journal.read(actor,actor),null);
 await invoke();assert.equal(remote,1);assert.equal(pending,null);assert.equal(error,'');assert.equal(await journal.read(actor,actor),null);
});
