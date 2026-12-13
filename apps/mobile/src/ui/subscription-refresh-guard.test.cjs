const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let pay;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='pay')pay=node.initializer;ts.forEachChild(node,visit)}visit(tree);assert.ok(pay);
const js=ts.transpileModule(`return ${pay.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
for(const scenario of ['loading','new-snapshot'])test(`new checkout does not dispatch after ${scenario} during local preparation`,async()=>{
 const data={snapshot:'inicial'},readState={current:{loading:false,error:'',data}},requestKey='00000000-0000-4000-8000-000000000001';let held=null,sent=0,error='';
 const deps={guard:{current:false},readState,snapshot:{catalog:{plans:[{code:'business',periods:[{months:1,amount_cents:29900}]}],price_version:1}},resource:{loading:false,error:''},setBusy(){},setError(v){error=v},plan:'business',months:1,pending:null,current:null,scope:{businessId:'business'},randomUUID:()=>requestKey,receipt:null,finish(){throw Error('unexpected')},journal:{async begin(_s,r){held=r;if(scenario==='loading')readState.current.loading=true;else readState.current.data={snapshot:'actualizado'};}},setPending(v){held=v},service:{async checkout(){sent++}},setReceipt(){},subscriptionErrorMessage:()=> 'error'};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.equal(sent,0);assert.equal(held.operation_key,requestKey);assert.match(error,/solicitud no se envió/i);assert.equal(deps.guard.current,false);
});
