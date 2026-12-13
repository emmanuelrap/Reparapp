const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
test('location preparation recovers a persisted request or keeps the same unconfirmed request',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');
 const tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
 const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const scenario of ['persisted','not-persisted','read-fails','other-pending']){
  const request={business_id:'business',operation_key:'first',action:'create',name:'Local',timezone:'America/Mexico_City',sector:'mobile'};
  const other={...request,operation_key:'previous'};let visible=null,remote=0,error='';
  const journal={async write(){throw Error('uncertain')},async read(){if(scenario==='read-fails')throw Error('read');return scenario==='persisted'?request:scenario==='other-pending'?other:null},async clear(){throw Error('unexpected')}};
  const deps={guard:{current:false},readState:{current:{loading:false,error:"",data:null}},lifecycleReadState:{current:{loading:false,error:"",data:null}},snapshot:{},resource:{loading:false,error:'',retry(){}},setBusy(){},setError(v){error=v},setField(){},setConfirm(){},setLifecycleConfirm(){},intention:null,normalizeLocationRequest:()=>request,scope:{actorId:'actor',businessId:'business'},randomUUID:()=>request.operation_key,name:'Local',zone:request.timezone,kind:'mobile',receipt:null,journal,alive:{current:true},setPending(v){visible=v},service:{async write(){remote++}},setReceipt(){},lifecycle:{retry(){}},ItemError:class extends Error{},setValidationAttempt(){},setCreateOpen(){},locationError:()=> 'error'};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))();
  assert.deepEqual(visible,scenario==='other-pending'?other:request);assert.equal(remote,0);assert.equal(error,'error');assert.equal(deps.guard.current,false);
 }
});
