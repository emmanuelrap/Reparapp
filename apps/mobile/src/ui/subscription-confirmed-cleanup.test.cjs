const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('the prior plan snapshot is hidden while a confirmed receipt is visible',()=>{
 const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8');
 assert.match(source,/\{!receipt&&!resource\.loading&&!resource\.error\?<Section title="Plan actual" tone="summary">/);
 assert.ok(source.indexOf('{receipt?<Section title="Operación correcta">')<source.indexOf('{snapshot?<>'));
});
test('subscription checkout restores focus through the shared outcome guard',()=>{
 const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8');
 assert.match(source,/focusSaveOutcome\(\{pending:!!pending,error,storageError:'',generalError:!!error/);
 assert.match(source,/nativeID=\{feedbackId\} accessibilityLabel=\{error\|\|undefined\}/);
 assert.match(source,/saveOrigin\.current=document\.activeElement;void pay\(\)/);
});
test('a confirmed simulated activation distinguishes local cleanup failure and never resends',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let pay;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='pay'&&n.initializer&&ts.isArrowFunction(n.initializer))pay=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(pay);
 const js=ts.transpileModule(`return ${pay.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const request={business_id:'business',operation_key:'operation',plan_code:'business',months:1};let pending=request,receipt=null,error='',calls=0,clears=0;
 const snapshot={catalog:{plans:[],price_version:1}};
 async function invoke(){const deps={guard:{current:false},readState:{current:{loading:false,error:'',data:null}},snapshot,resource:{loading:false,error:''},setBusy(){},setError(v){error=v},plan:'business',months:1,pending,current:null,scope:{businessId:'business'},randomUUID:()=> 'operation',receipt,finish:async()=>{if(++clears<3)throw Error('cleanup');pending=null},journal:{async begin(){}},setPending(v){pending=v},service:{async checkout(){calls++;return {plan_code:'business'}}},setReceipt(v){receipt=v},subscriptionErrorMessage:()=> 'unconfirmed'};await new Function(...Object.keys(deps),js)(...Object.values(deps))();}
 await invoke();assert.equal(calls,1);assert.ok(receipt);assert.match(error,/activación simulada ya se confirmó.*confirmación local/);
 await invoke();assert.equal(calls,1);assert.match(error,/activación simulada ya se confirmó.*confirmación local/);
 await invoke();assert.equal(calls,1);assert.equal(error,'');assert.equal(pending,null);
});
