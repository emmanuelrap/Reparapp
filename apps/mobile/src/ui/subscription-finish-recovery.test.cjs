const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');const {SubscriptionJournal}=require('../data/subscriptions.ts');const {SubscriptionError}=require('../domain/subscriptions.ts');
test('subscription finish retries a local clear whose acknowledgement was lost',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let finish;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='finish'&&n.initializer&&ts.isArrowFunction(n.initializer))finish=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(finish);const js=ts.transpileModule(`return ${finish.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actor='00000000-0000-4000-8000-000000000001',key='00000000-0000-4000-8000-000000000002',scope={actorId:actor,businessId:actor};
 const request={business_id:actor,action:'checkout',operation_key:key,plan_code:'business',months:1,expected_version:0,price_version:1,quoted_amount_cents:29900,acknowledge_simulation:true};
 let raw=null,first=true,pending=request,refreshes=0;
 const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null;if(first){first=false;throw Error('lost acknowledgement')}}};
 const journal=new SubscriptionJournal(storage);await journal.begin(scope,request);
 const fn=new Function('journal','scope','SubscriptionError','setPending','resource',js)(journal,scope,SubscriptionError,v=>{pending=v},{retry(){refreshes++}});
 await assert.rejects(fn(request));assert.deepEqual(pending,request);assert.equal(await journal.read(scope),null);assert.equal(refreshes,0);
 await fn(request);assert.equal(pending,null);assert.equal(refreshes,1);
});
