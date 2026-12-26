const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const tree=ts.createSourceFile('AttentionScreen.tsx',fs.readFileSync(path.join(__dirname,'AttentionScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let effect;
function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='useEffect'&&n.arguments[0]?.getText(tree).includes('drafts.read({...scope,jobId})'))effect=n.arguments[0];ts.forEachChild(n,visit);}visit(tree);assert.ok(effect);
const code=ts.transpileModule(`return (${effect.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('changing scope clears old capture and prior consultation result before reading',async()=>{
 const old={title:'Borrador anterior',date:'2026-11-15'},capture={current:old},consultFocus={current:{}},captureScope={current:JSON.stringify(['actor','business','old-job'])},calls=[];
 const deps={jobId:'new-job',scope:{actorId:'actor',businessId:'business'},capture,captureScope,consultFocus,generation:{current:0},drafts:{read:async()=>{throw Error('unavailable');}},setDraftReady:()=>{},setDraftError:()=>{},setDiscardError:()=>{},setWriteConflict:()=>{},setPreviousCapture:()=>{},setConsultResult:v=>calls.push(['consult',v]),setTitle:v=>calls.push(['title',v]),setDate:v=>calls.push(['date',v]),setField:()=>{},setDraftStatus:()=>{}};
 new Function(...Object.keys(deps),code)(...Object.values(deps))();await Promise.resolve();await Promise.resolve();assert.equal(capture.current,null);assert.ok(calls.some(([name,value])=>name==='consult'&&value===null));assert.ok(calls.some(([name,value])=>name==='title'&&value===''));assert.ok(calls.some(([name,value])=>name==='date'&&value===''));
});
test('retrying the same scope retains its in-memory capture while reading',async()=>{
 const old={title:'Borrador anterior',date:'2026-11-15'},capture={current:old};
 const deps={jobId:'job',scope:{actorId:'actor',businessId:'business'},capture,captureScope:{current:JSON.stringify(['actor','business','job'])},consultFocus:{current:undefined},generation:{current:0},drafts:{read:()=>new Promise(()=>{})},setDraftReady:()=>{},setDraftError:()=>{},setDiscardError:()=>{},setWriteConflict:()=>{},setPreviousCapture:()=>{},setConsultResult:()=>{},setTitle:()=>{},setDate:()=>{},setField:()=>{},setDraftStatus:()=>{}};
 new Function(...Object.keys(deps),code)(...Object.values(deps))();assert.equal(capture.current,old);
});
