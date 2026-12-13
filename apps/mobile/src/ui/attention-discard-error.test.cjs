const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'AttentionScreen.tsx'),'utf8');
const tree=ts.createSourceFile('AttentionScreen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let handler;
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='discardDraft')handler=node.initializer;ts.forEachChild(node,visit);}visit(tree);assert.ok(handler);
const js=ts.transpileModule(`return (${handler.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('failed reminder discard closes confirmation and retains the capture',async()=>{
 const capture={current:{title:'Llamar',date:'2026-11-15'}},lock={current:false},generation={current:0};let dialog=true,busy=false,error='',discardError=false,status='Guardando borrador…',title='Llamar',date='2026-11-15';
 const ctx={lock,pending:null,jobId:'test',capture,generation,scope:{},drafts:{clear:async()=>{throw Error('storage');}},setBusy:v=>busy=v,setDiscard:v=>dialog=v,setDiscardError:v=>discardError=v,setDraftStatus:v=>status=v,setDraftError:v=>error=v,setTitle:v=>title=v,setDate:v=>date=v,setField:()=>{}};
 await new Function(...Object.keys(ctx),js)(...Object.values(ctx))();
 assert.equal(dialog,false);assert.equal(busy,false);assert.equal(lock.current,false);assert.equal(discardError,true);assert.equal(status,'');assert.match(error,/no se pudo descartar/i);assert.deepEqual(capture.current,{title:'Llamar',date:'2026-11-15'});assert.equal(title,'Llamar');assert.equal(date,'2026-11-15');
});
test('retry after discard failure repeats discard rather than overwriting a newer draft',()=>{
 let retry;function find(node){if(ts.isJsxAttribute(node)&&node.name.getText(tree)==='onRetry'&&node.initializer?.getText(tree).includes('discardError'))retry=node.initializer.expression;ts.forEachChild(node,find);}find(tree);assert.ok(retry);
 const code=ts.transpileModule(`return (${retry.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let discards=0,writes=0;
 const ctx={writeConflict:false,consultResult:null,consultDraft:()=>{},discardError:true,discardDraft:()=>{discards++;},draftReady:true,capture:{current:{}},persist:()=>{writes++;},setRestore:()=>{}};
 new Function(...Object.keys(ctx),code)(...Object.values(ctx))();assert.equal(discards,1);assert.equal(writes,0);
});
test('retry after a failed consultation never discards the capture',()=>{
 let retry;function find(node){if(ts.isJsxAttribute(node)&&node.name.getText(tree)==='onRetry'&&node.initializer?.getText(tree).includes('discardError'))retry=node.initializer.expression;ts.forEachChild(node,find);}find(tree);assert.ok(retry);
 const code=ts.transpileModule(`return (${retry.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let consultations=0,discards=0;
 const ctx={writeConflict:false,consultResult:{failed:true},consultDraft:()=>{consultations++;},discardError:true,discardDraft:()=>{discards++;},draftReady:true,capture:{current:{}},persist:()=>{},setRestore:()=>{}};
 new Function(...Object.keys(ctx),code)(...Object.values(ctx))();assert.equal(consultations,1);assert.equal(discards,0);
});
test('discard failure blocks only reminder editing, not actions on existing notices',()=>{
 let blocked,draftBlocked;function find(node){if(ts.isVariableDeclaration(node)){if(node.name.getText(tree)==='blocked')blocked=node.initializer;if(node.name.getText(tree)==='draftBlocked')draftBlocked=node.initializer;}ts.forEachChild(node,find);}find(tree);
 assert.ok(blocked);assert.ok(draftBlocked);assert.doesNotMatch(blocked.getText(tree),/discardError/);assert.match(draftBlocked.getText(tree),/discardError/);
 const reminder=source.match(/<Section title=\{'Nuevo recordatorio[^\n]+/);assert.ok(reminder);assert.match(reminder[0],/disabled=\{draftBlocked\}/);
});
test('consulting after a conflict preserves the old capture and only reads the stored one',async()=>{
 let consult;function find(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='consultDraft')consult=node.initializer;ts.forEachChild(node,find);}find(tree);assert.ok(consult);
 const code=ts.transpileModule(`return (${consult.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const original={title:'Anterior',date:'2026-11-15'},saved={title:'Guardada',date:'2026-11-20'},capture={current:original},generation={current:0};let backup=null,error='error',flag=true,title='',date='',writes=0,busy=false;
 const ctx={Platform:{OS:'native'},consultFocus:{current:undefined},lock:{current:false},pending:null,previousCapture:null,setUnconfirmedDraft(){},jobId:'test',discardError:true,writeConflict:false,capture,generation,scope:{},alive:{current:true},drafts:{read:async()=>saved,write:()=>writes++,clear:()=>writes++},setConsultResult:()=>{},setBusy:v=>busy=v,setPreviousCapture:v=>backup=v,setTitle:v=>title=v,setDate:v=>date=v,setField:()=>{},setDraftError:v=>error=v,setDiscardError:v=>flag=v,setWriteConflict:()=>{},setDraftStatus:()=>{}};
 await new Function(...Object.keys(ctx),code)(...Object.values(ctx))();assert.equal(backup,original);assert.equal(capture.current,saved);assert.equal(title,saved.title);assert.equal(date,saved.date);assert.equal(error,'');assert.equal(flag,false);assert.equal(busy,false);assert.equal(writes,0);
});
test('a failed consultation leaves the visible capture intact',async()=>{
 let consult;function find(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='consultDraft')consult=node.initializer;ts.forEachChild(node,find);}find(tree);
 const code=ts.transpileModule(`return (${consult.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;const capture={current:{title:'Anterior',date:'2026-11-15'}};let error='',backup=null,changed=false;
 const ctx={Platform:{OS:'native'},consultFocus:{current:undefined},lock:{current:false},pending:null,previousCapture:null,setUnconfirmedDraft(){},jobId:'test',discardError:true,writeConflict:false,capture,generation:{current:0},scope:{},alive:{current:true},drafts:{read:async()=>{throw Error('storage');}},setConsultResult:()=>{},setBusy:()=>{},setPreviousCapture:v=>backup=v,setTitle:()=>changed=true,setDate:()=>changed=true,setField:()=>{},setDraftError:v=>error=v,setDiscardError:()=>{},setWriteConflict:()=>{},setDraftStatus:()=>{}};
 await new Function(...Object.keys(ctx),code)(...Object.values(ctx))();assert.equal(capture.current.title,'Anterior');assert.equal(backup,null);assert.equal(changed,false);assert.match(error,/no se pudo consultar/i);
});
