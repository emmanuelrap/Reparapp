const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');
const ts = require('typescript');
const source=readFileSync(require('node:path').join(__dirname,'JobItemsPanel.tsx'),'utf8');
const tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let save;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='save'&&n.initializer&&ts.isArrowFunction(n.initializer))save=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(save);
const js=ts.transpileModule(`return (${save.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
class ItemError extends Error {constructor(code){super(code);this.code=code}}
async function run(edit){
 const current={current:{fields:{kind:'service',name:'original'},pending:null}}, errors=[];let rejectWrite,calls=0;
 const drafts={write:async()=>{calls++},releasePending:async()=>new Promise((resolve,reject)=>{rejectWrite=reject}),clear:async()=>{throw Error('unexpected')}};
 const fn=new Function('saving','current','setBusy','setError','setFeedback','itemRequest','scope','randomUUID','setDraft','drafts','writer','mounted','setNotice','resource','onSaved','itemFieldFeedback','serviceFeedbackFields','setPurchaseOpen','setWarrantyOpen','itemErrorMessage','ItemError','closed','setReady','setRestoreError','detachedCopy','unconfirmedDraft','setUnconfirmedDraft',js)({current:false},current,()=>{},x=>errors.push(x),()=>{},()=>({operation_key:'fixture'}),{},()=> 'fixture',()=>{},drafts,{add:async()=>{throw new ItemError('VALIDATION_ERROR')}},{current:true},()=>{},{retry:()=>{}},()=>{},()=>null,{},()=>{},()=>{},()=> 'validation',ItemError,false,()=>{},x=>errors.push(x),false,null,()=>{});
 const running=fn();await new Promise(resolve=>setImmediate(resolve));if(edit)current.current={...current.current,fields:{...current.current.fields,name:'edited'}};rejectWrite(Error('storage'));await running;return errors;
}
test('late draft write failure belongs only to the capture that produced it',async()=>{
 assert.equal((await run(false)).at(-1),'No se pudo confirmar el borrador. Vuelve a consultar.');
 assert.equal((await run(true)).at(-1),'validation');
});
