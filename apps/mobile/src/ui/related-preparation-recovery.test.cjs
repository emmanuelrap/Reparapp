const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('intervention and replacement retain or recover uncertain local intents',async()=>{
 for(const file of ['ClaimInterventionsPanel.tsx','MaterialReplacementsPanel.tsx']){
  const source=fs.readFileSync(path.join(__dirname,file),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  for(const scenario of ['same','other','read-fails','missing']){
   const request={operation_key:'new'},other={operation_key:'old'};let visible=null,sends=0;const journal={async save(){throw Error('uncertain')},async read(){if(scenario==='read-fails')throw Error('read');return scenario==='same'?request:scenario==='other'?other:null}};
   const deps={lock:{current:false},ready:true,readState:{current:{loading:false,error:'',data:{}}},storageError:'',setBusy(){},setError(){},pending:null,journal,scope:{},setPending(v){visible=v},service:{async create(){sends++},async link(){sends++}},setSelected(){},setConfirm(){},resource:{retry(){}},ItemError:class extends Error{},setStorageError(){}};
   await new Function(...Object.keys(deps),js)(...Object.values(deps))(request);assert.deepEqual(visible,scenario==='other'?other:request,`${file} ${scenario}`);assert.equal(sends,0);assert.equal(deps.lock.current,false);
  }
 }
});
