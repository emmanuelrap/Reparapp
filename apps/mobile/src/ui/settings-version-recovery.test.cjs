const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
test('leaving settings editor refreshes the read and identifies a recovered older draft',()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8');
 assert.match(source,/onClose=\{\(\)=>\{setEditing\(false\);r\.retry\(\);\}\}/);
 assert.match(source,/!draft\.pending&&\(versionConflict\|\|draft\.expectedVersion!==entry\.version\)/);
 assert.match(source,/disabled=\{copyActive\|\|staleDraft\} onPress=\{saveWithFocus\}/);
 assert.match(source,/if\(copyActive\|\|staleDraft\|\|!ready\|\|!draft\|\|lock\.current\)return/);
 assert.match(source,/Este borrador parte de una versión anterior/);
 assert.match(source,/Tu edición aún no se ha aplicado al negocio/);
});
test('an older draft is blocked without preventing an existing uncertain retry',()=>{
 const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let stale,handler;
 function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='staleDraft')stale=n.initializer;if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='saveWithFocus')handler=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(stale&&handler);
 const compile=n=>ts.transpileModule(`return (${n.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const isStale=(draft,entry,versionConflict=false)=>new Function('draft','entry','versionConflict',compile(stale))(draft,entry,versionConflict);
 assert.equal(isStale({expectedVersion:1,pending:null},{version:2}),true);assert.equal(isStale({expectedVersion:1,pending:{operation_key:'same'}},{version:2},true),false);assert.equal(isStale({expectedVersion:2,pending:null},{version:2}),false);assert.equal(isStale({expectedVersion:2,pending:null},{version:2},true),true);
 let calls=0;const deps={copyActive:false,staleDraft:true,ready:true,draft:{},lock:{current:false},Platform:{OS:'web'},saveOrigin:{current:null},document:{activeElement:null},setSaveActive(){},save:async()=>{calls++},alive:{current:true},setSaveSettled(){}};
 new Function(...Object.keys(deps),compile(handler))(...Object.values(deps))();assert.equal(calls,0);
});
