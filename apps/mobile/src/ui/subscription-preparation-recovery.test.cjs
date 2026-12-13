const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('subscription preparation retains or recovers its existing intent without a checkout',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let pay;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='pay'&&n.initializer&&ts.isArrowFunction(n.initializer))pay=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(pay);
 const js=ts.transpileModule(`return ${pay.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const scenario of ['same','other','read-fails','not-persisted']){
  const request={business_id:'business',action:'checkout',operation_key:'new',plan_code:'business',months:1,expected_version:0,price_version:1,quoted_amount_cents:29900,acknowledge_simulation:true};const stored={...request,operation_key:'old',plan_code:'personal'};let visible=null,remote=0;
  const journal={async begin(){throw Error('uncertain')},async read(){if(scenario==='read-fails')throw Error('read');return scenario==='same'?request:scenario==='other'?stored:null}};
  const deps={guard:{current:false},readState:{current:{loading:false,error:'',data:undefined}},snapshot:{catalog:{plans:[{code:'business',periods:[{months:1,amount_cents:29900}]}],price_version:1}},resource:{loading:false,error:''},setBusy(){},setError(){},plan:'business',months:1,pending:null,current:null,scope:{businessId:'business'},randomUUID:()=> 'new',receipt:null,finish(){throw Error('unexpected')},journal,setPending(v){visible=v},service:{async checkout(){remote++}},setReceipt(){},subscriptionErrorMessage:()=> 'error'};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.deepEqual(visible,scenario==='other'?stored:request,scenario);assert.equal(remote,0);assert.equal(deps.guard.current,false);
 }
});
