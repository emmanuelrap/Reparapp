const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const tree=ts.createSourceFile('AttentionScreen.tsx',fs.readFileSync(path.join(__dirname,'AttentionScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let effect;
function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='useEffect'&&n.arguments[0]?.getText(tree).includes('consultResult.failed?consultErrorId'))effect=n.arguments[0];ts.forEachChild(n,visit);}visit(tree);assert.ok(effect);
const code=ts.transpileModule(`return (${effect.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function run({result,busy=false,active=true}){const origin={},consultFocus={current:origin},calls=[],document={getElementById:id=>id},deps={busy,consultResult:result,consultFocus,Platform:{OS:'web'},screenFocused:{current:active},focusAttentionFeedback:(...args)=>calls.push(args),document,consultErrorId:'error',consultFeedbackId:'copy'};new Function(...Object.keys(deps),code)(...Object.values(deps))();return {calls,consultFocus,origin};}
test('consult result focuses the error on failure and the previous capture on success',()=>{for(const [failed,target] of [[true,'error'],[false,'copy']]){const r=run({result:{failed}});assert.equal(r.calls[0][0],target);assert.equal(r.calls[0][1],r.origin);assert.equal(r.consultFocus.current,undefined);}});
test('consult result does not focus while pending or after leaving the route',()=>{const pending=run({result:null,busy:true});assert.equal(pending.calls.length,0);assert.equal(pending.consultFocus.current,pending.origin);assert.equal(run({result:{failed:true},active:false}).calls.length,0);});
test('leaving and returning before a delayed consult result does not restore its old focus',()=>{
 let callback;
 function find(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='useFocusEffect')callback=n.arguments[0]?.arguments?.[0];ts.forEachChild(n,find);}find(tree);assert.ok(callback);
 const screenFocused={current:false},consultFocus={current:{}},completionFocus={current:{}},calls=[];
 const activate=new Function('screenFocused','consultFocus','completionFocus',ts.transpileModule(`return (${callback.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText)(screenFocused,consultFocus,completionFocus);
 const leave=activate();assert.equal(screenFocused.current,true);leave();assert.equal(consultFocus.current,undefined);assert.equal(completionFocus.current,undefined);activate();
 const deps={busy:false,consultResult:{failed:false},consultFocus,Platform:{OS:'web'},screenFocused,focusAttentionFeedback:(...args)=>calls.push(args),document:{getElementById:id=>id},consultErrorId:'error',consultFeedbackId:'copy'};
 new Function(...Object.keys(deps),code)(...Object.values(deps))();assert.equal(calls.length,0);
});
