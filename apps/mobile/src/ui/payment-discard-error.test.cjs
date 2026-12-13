const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
test('failed payment discard closes the dialog and retains the capture',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'PaymentsPanel.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let handler;
 function visit(node){if(ts.isJsxAttribute(node)&&node.name.getText(tree)==='onPress'&&node.initializer&&node.initializer.getText(tree).includes('discardIfUnchanged'))handler=node.initializer.expression;ts.forEachChild(node,visit);}visit(tree);assert.ok(handler);
 const js=ts.transpileModule(`return ${handler.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const current={current:{pending:null,amount:'120'}};let dialog='discard',error='',busy=false,writes=0;
 const deps={copyActive:false,setUnconfirmedDraft(){},dialog,saving:{current:false},current,setBusy:v=>{busy=v;},editorDrafts:{async discardIfUnchanged(){throw Error('storage');}},scope:{},mounted:{current:true},setDraft(){throw Error('unexpected');},setDialog:v=>{dialog=v;},setReady(){},setRestoreError(){},setNotice(){},setError:v=>{error=v;},paymentErrorMessage:()=> 'No se pudo conservar',save(){writes++;}};
 new Function(...Object.keys(deps),js)(...Object.values(deps))();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(dialog,null);assert.equal(error,'No se pudo conservar');assert.equal(current.current.amount,'120');assert.equal(busy,false);assert.equal(writes,0);
});
