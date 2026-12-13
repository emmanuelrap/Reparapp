const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'WarrantyClaimsPanel.tsx'),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='save'&&node.initializer&&ts.isArrowFunction(node.initializer))save=node.initializer;ts.forEachChild(node,visit)}visit(tree);assert.ok(save);
const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
for(const cleanupFails of [false,true])for(const [action,status] of [['create','received'],['transition','reviewing'],['transition','resolved']])test(`confirmed ${action}/${status} preserves unrelated captures; cleanup fails=${cleanupFails}`,async()=>{
 let problem='Falla pendiente',resolution='Evaluación pendiente',selected={id:'otra'},decision='resolved';
 const deps={lock:{current:false},ready:true,readState:{current:{loading:false,error:'',data:{}}},itemId:'item',problem,resolution,selected,setBusy(){},setError(){},setField(){},pending:null,journal:{async save(){},async clear(){if(cleanupFails)throw Error('cleanup')},async read(){return null}},scope:{},setPending(){},setDurablePending(){},service:{async write(){}},setSelected(v){selected=v},setProblem(v){problem=v},setResolution(v){resolution=v},setDecision(v){decision=v},resource:{retry(){}},ItemError:class extends Error{},setStorageError(){},setReady(){}};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))({operation_key:'test',action,status,item_id:'item',problem:'Falla pendiente',claim_id:'otra',resolution:'Evaluación pendiente'});
 if(action==='create'){assert.equal(problem,'');assert.equal(resolution,'Evaluación pendiente');assert.deepEqual(selected,{id:'otra'});}
 else if(status==='reviewing'){assert.equal(problem,'Falla pendiente');assert.equal(resolution,'Evaluación pendiente');assert.deepEqual(selected,{id:'otra'});}
 else{assert.equal(problem,'Falla pendiente');assert.equal(resolution,'');assert.equal(selected,null);assert.equal(decision,null);}
});
for(const request of [{action:'create',status:'received',item_id:'otro',problem:'Falla anterior'},{action:'transition',status:'resolved',claim_id:'otra distinta',resolution:'Evaluación anterior'}])test(`recovered ${request.action} does not clear a different visible capture`,async()=>{
 let problem='Falla actual',resolution='Evaluación actual',selected={id:'actual'};
 const deps={lock:{current:false},ready:true,readState:{current:{loading:false,error:'',data:{}}},itemId:'actual',problem,resolution,selected,setBusy(){},setError(){},setField(){},pending:null,journal:{async save(){},async clear(){}},scope:{},setPending(){},setDurablePending(){},service:{async write(){}},setSelected(v){selected=v},setProblem(v){problem=v},setResolution(v){resolution=v},setDecision(){},resource:{retry(){}},ItemError:class extends Error{},setStorageError(){},setReady(){}};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))({...request,operation_key:'test'});
 assert.equal(problem,'Falla actual');assert.equal(resolution,'Evaluación actual');assert.deepEqual(selected,{id:'actual'});
});
