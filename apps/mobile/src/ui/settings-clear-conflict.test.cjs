const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('settings does not close when local confirmation belongs to another draft',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
 const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const request={operation_key:'first'},draft={pending:request,expectedVersion:1,fields:{}},different={pending:{operation_key:'other'}};let closed=0,error='',calls=0,ready=true;
 const drafts={async write(){},async clear(){return false},async read(){return different}};
 class ItemError extends Error{constructor(code){super(code);this.code=code}}
 const deps={copyActive:false,draft,ready:true,latest:{current:draft},editorDrafts:{write:(...a)=>drafts.write(...a),clear:(...a)=>drafts.clear(...a)},setReady(v){ready=v},lock:{current:false},setBusy(){},setError(v){error=v},setField(){},normalizeSettings(){throw Error('unexpected')},scope:{businessId:'business'},randomUUID(){throw Error('unexpected')},drafts,alive:{current:true},setDraftError(){},setUnconfirmedCapture(){},setDraft(){},service:{async write(){calls++}},onSaved(){closed++},ItemError,settingsError:()=> 'storage error',setTemplatesOpen(){},settingsLimits:{}};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.equal(calls,1);assert.equal(closed,0);assert.match(error,/ajustes se guardaron/);assert.equal(ready,false);
});
