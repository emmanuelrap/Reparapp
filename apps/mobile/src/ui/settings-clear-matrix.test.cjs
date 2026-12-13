const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('settings clear verifies missing draft and blocks on failed reread',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const scenario of ['missing','read-fails','cleared']){
  const request={operation_key:'first'},draft={pending:request,expectedVersion:1,fields:{}};let closed=0,error='',reads=0,ready=true;
  const drafts={async write(){},async clear(){return scenario==='cleared'},async read(){reads++;if(scenario==='read-fails')throw Error('unavailable');return null}};
  class ItemError extends Error{constructor(code){super(code);this.code=code}}
  const deps={copyActive:false,draft,ready:true,latest:{current:draft},editorDrafts:{write:(...a)=>drafts.write(...a),clear:(...a)=>drafts.clear(...a)},setReady(v){ready=v},lock:{current:false},setBusy(){},setError(v){error=v},setField(){},normalizeSettings(){throw Error('unexpected')},scope:{businessId:'business'},randomUUID(){throw Error('unexpected')},drafts,alive:{current:true},setDraftError(){},setUnconfirmedCapture(){},setDraft(){},service:{async write(){}},onSaved(){closed++},ItemError,settingsError:()=> 'storage error',setTemplatesOpen(){},settingsLimits:{}};
  await new Function(...Object.keys(deps),js)(...Object.values(deps))();
  assert.equal(closed,scenario==='read-fails'?0:1,scenario);assert.equal(reads,scenario==='cleared'?0:1,scenario);if(scenario==='read-fails'){assert.equal(ready,false);assert.match(error,/ajustes se guardaron/)}
 }
});
