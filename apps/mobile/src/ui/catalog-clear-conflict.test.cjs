const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
test('catalog blocks new edits and requests reread when cleanup does not confirm',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'ServiceCatalogScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let save;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);const js=ts.transpileModule(`return ${save.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const request={operation_key:'old',action:'create'},draft={pending:request},current={current:draft};let ready=true,restore='',notice='',sends=0,reads=0;
 const deps={copyActive:false,saving:{current:false},current,ready:true,canManage:true,setBusy(){},setError(){},setFieldError(){},catalogRequest(){throw Error('unexpected')},scope:{},randomUUID(){throw Error('unexpected')},setUnconfirmedDraft(){},setDraft(){},editorDrafts:{async write(){},async clear(){return false}},service:{async write(){sends++;return {changed:true,entry:{is_archived:false}}}},mounted:{current:true},setSearch(){},setArchived(){},setNotice(v){notice=v},resource:{retry(){reads++}},ItemError:class extends Error{},aliases:{},setValidationAttempt(){},setWarrantyOpen(){},catalogErrorMessage:()=> 'error',setReady(v){ready=v},setRestoreError(v){restore=v}};
 await new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.equal(sends,1);assert.equal(ready,false);assert.match(restore,/captura local/i);assert.equal(notice,'');assert.equal(reads,1);
});

test('starting a catalog save removes the prior status notice',()=>{const s=fs.readFileSync(path.join(__dirname,'ServiceCatalogScreen.tsx'),'utf8');assert.match(s,/saving\.current=true;setBusy\(true\);setError\(''\);setNotice\(''\);setFieldError\(null\)/)});

test('starting a supply catalog save removes the prior status notice',()=>{const s=fs.readFileSync(path.join(__dirname,'SupplyCatalogScreen.tsx'),'utf8');assert.match(s,/saving\.current=true;setBusy\(true\);setError\(''\);setNotice\(''\);setFieldError\(null\)/)});

test('catalog local cleanup failure is handled after confirmed service response',()=>{const s=fs.readFileSync(path.join(__dirname,'ServiceCatalogScreen.tsx'),'utf8');assert.match(s,/const result=await service\.write\(scope,pending\);let cleared=false;try\{cleared=await editorDrafts\.clear\(scope,pending\.operation_key\);\}catch\{/);assert.match(s,/if\(cleared===false\)[\s\S]{0,220}El servicio se confirmó/)});

test('supply local cleanup failure is handled after confirmed response',()=>{const s=fs.readFileSync(path.join(__dirname,'SupplyCatalogScreen.tsx'),'utf8');assert.match(s,/const result=await service\.write\(scope,pending\);let cleared=false;try\{cleared=await editorDrafts\.clear\(scope,pending\.operation_key\);\}catch\{/);assert.match(s,/if\(cleared===false\)[\s\S]{0,220}El registro se confirmó/)});
