const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

test('an active temporary copy registers a removable browser unload warning',()=>{
 const source=fs.readFileSync(path.join(__dirname,'useUnsavedCopyUnloadGuard.ts'),'utf8');
 const tree=ts.createSourceFile('guard.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const fn=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='guardUnsavedCopyUnload');
 assert.ok(fn);
 const js=ts.transpileModule(fn.getText(tree).replace(/^export /,''),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const bind=new Function(`${js};return guardUnsavedCopyUnload;`)();
 let listener,removed;const target={addEventListener(type,callback){assert.equal(type,'beforeunload');listener=callback;},removeEventListener(type,callback){assert.equal(type,'beforeunload');removed=callback;}};
 const cleanup=bind(target);let prevented=false;const event={returnValue:true,preventDefault(){prevented=true;}};
 listener(event);assert.equal(prevented,true);assert.equal(event.returnValue,'');cleanup();assert.equal(removed,listener);
});

test('only the existing transient-copy guards activate the unload warning',()=>{
 const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
 assert.match(read('useUnsavedCopyUnloadGuard.ts'),/!active \|\| Platform\.OS !== 'web'/);
 assert.match(read('DetailCopyGuard.tsx'),/useUnsavedCopyUnloadGuard\(copies\.size>0\)/);
 assert.match(read('UnsavedCopyNavigationGuard.tsx'),/useUnsavedCopyUnloadGuard\(active\)/);
 assert.match(read('RecordEditor.tsx'),/useUnsavedCopyUnloadGuard\(copyActive\|\|unconfirmedEdit\)/);
 assert.match(read('ReceiveScreen.tsx'),/useUnsavedCopyUnloadGuard\(!!conflictCopy\)/);
 assert.match(read('BusinessSettingsScreen.tsx'),/useUnsavedCopyUnloadGuard\(owner&&!!offlineCopy\)/);
 assert.match(read('BusinessSettingsScreen.tsx'),/const copyActive=conflictCopy\?\.scope===copyScope/);
 assert.match(read('BusinessSettingsScreen.tsx'),/useUnsavedCopyUnloadGuard\(copyActive\|\|unconfirmedCapture\)/);
});

test('conflict messages do not instruct copying after a temporary copy is discarded',()=>{
 for(const file of ['DiagnosisPanel.tsx','JobMediaPanel.tsx']){
  const source=fs.readFileSync(path.join(__dirname,file),'utf8');
  assert.doesNotMatch(source,/copia lo que necesites antes de salir|copia tus datos antes de volver a consultar/);
  assert.match(source,/vuelve a consultar/);
 }
});

test('reception protects a transient copy on navigation even without a draft',()=>{
 const source=fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8');
 assert.match(source,/usePreventRemove\(Boolean\(conflictCopy \|\| draft && !completed\.current\)/);
 assert.match(source,/if \(conflictCopy\) \{ setCopyExitAction\(data\.action\); return; \}/);
 assert.match(source,/Conservar copia/);assert.match(source,/Salir y perder copia/);
 assert.match(source,/persist\(latest\.current\)\.then/);
 assert.match(source,/const locked = busy \|\| Boolean\(draft.pending_request\) \|\| Boolean\(conflictCopy\)/);
 assert.match(source,/!conflictCopyRef\.current/);
});

test('reception does not focus a copy warning after leaving its route',()=>{
 const source=fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8');
 const tree=ts.createSourceFile('receive.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let effect;
 function visit(node){if(ts.isCallExpression(node)&&node.expression.getText(tree)==='useEffect'&&node.arguments[0]&&node.arguments[0].getText(tree).includes('copyWarningRouteActive.current'))effect=node.arguments[0];ts.forEachChild(node,visit);}visit(tree);assert.ok(effect);
 const js=ts.transpileModule(`return (${effect.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 let callback,focused=0,scrolled=0;const route={current:true};const deps={copyWarningAttempt:1,copyWarningRouteActive:route,requestAnimationFrame:fn=>{callback=fn;return 1;},cancelAnimationFrame(){},Platform:{OS:'web'},document:{getElementById(){return {};}},copyWarningId:'warning',copyWarningOrigin:{current:null},focusAttentionFeedback(){focused++;return true;},scroll:{current:{scrollTo(){scrolled++;}}}};
 new Function(...Object.keys(deps),js)(...Object.values(deps))();route.current=false;callback();assert.equal(focused,0);assert.equal(scrolled,0);
 route.current=true;callback();assert.equal(focused,1);assert.equal(scrolled,1);
});
