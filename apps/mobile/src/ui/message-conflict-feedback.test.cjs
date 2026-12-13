const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
const {ItemError}=require('../domain/job-items.ts');
test('el aviso distingue resultado ya registrado de error de comunicación',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'CustomerMessageScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let run;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='run'&&n.initializer&&ts.isArrowFunction(n.initializer))run=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(run);
 const js=ts.transpileModule(`return ${run.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let error='',journal=null;
 const dispatch={current:{phase:'observed',synced:true}},deps={setIntentMissing(){},setLocalResultConflict(){},setDraftConflict(){},lock:{current:false},deferredDispatchRestore:{current:null},setRestoreDispatch(){},dispatchReady:true,ItemError,setSaving(){},setError(v){error=v},alive:{current:true},dispatch,messageHistoryError:()=> 'error de comunicación',setJournal(v){journal=v},setHistoryRevision(){}};
 deps.activeDispatch={current:deps.dispatch};await new Function(...Object.keys(deps),js)(...Object.values(deps))(async()=>{throw new ItemError('OPERATION_PENDING')});
 assert.match(error,/ya tiene un resultado registrado/);assert.equal(journal,dispatch.current);
 dispatch.current={phase:'armed'};deps.activeDispatch={current:deps.dispatch};await new Function(...Object.keys(deps),js)(...Object.values(deps))(async()=>{throw new ItemError('OPERATION_PENDING')});assert.match(error,/cambió o hay otra acción en curso/);
});
