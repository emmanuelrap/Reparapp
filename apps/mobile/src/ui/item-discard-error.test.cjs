const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
for(const file of ['JobItemsPanel.tsx','ServiceEditor.tsx','MaterialEditor.tsx','FollowupPanel.tsx'])test(`${file}: failed discard closes decision and preserves draft`,async()=>{
 const source=fs.readFileSync(path.join(__dirname,file),'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let handler;
 function visit(n){if(ts.isJsxAttribute(n)&&n.name.getText(tree)==='onPress'&&n.initializer&&n.initializer.getText(tree).includes('discardIfUnchanged'))handler=n.initializer.expression;ts.forEachChild(n,visit);}visit(tree);assert.ok(handler);
 const js=ts.transpileModule(`return ${handler.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const current={current:{pending:null,fields:{name:'Borrador'}}};let dialog='discard',open=true,error='',busy=false,writes=0;
 const store={async discardIfUnchanged(){throw Error('storage');}};
 const deps={copyActive:false,dialog,saving:{current:false},current,setBusy:v=>{busy=v;},drafts:store,editorDrafts:store,scope:{},mounted:{current:true},setDiscardOpen:v=>{open=v;},setDialog:v=>{dialog=v;},setError:v=>{error=v;},itemErrorMessage:()=> 'No se pudo conservar',materialEditErrorMessage:()=> 'No se pudo conservar',save(){writes++;}};
 new Function(...Object.keys(deps),js)(...Object.values(deps))();await new Promise(resolve=>setImmediate(resolve));
 if(file==='JobItemsPanel.tsx')assert.equal(open,false);else assert.equal(dialog,null);
 assert.equal(error,file==='FollowupPanel.tsx'?'No se pudo descartar el borrador.':'No se pudo conservar');assert.equal(current.current.fields.name,'Borrador');assert.equal(busy,false);assert.equal(writes,0);
});
