import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
for(const file of ['JobItemsPanel.tsx','PaymentsPanel.tsx','ServiceCatalogScreen.tsx','SupplyCatalogScreen.tsx']){
 test(`${file}: feedback follows the latest capture`,async()=>{
  const source=readFileSync(new URL(file,import.meta.url),'utf8');
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let callback:ts.ArrowFunction|undefined;
  function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='commit'&&n.initializer&&ts.isArrowFunction(n.initializer))callback=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(callback);
  const js=ts.transpileModule(`const commit=${callback.getText(tree)}; return commit;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const pending:{resolve:()=>void;reject:()=>void}[]=[];
  const state={notice:'',error:'',unconfirmed:false},current={current:null as object|null},mounted={current:true},saving={current:false};
  const drafts={write:()=>new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}))};
  const setNotice=(v:string)=>state.notice=v,setError=(v:string)=>state.error=v;
  const commit=new Function('copyActive','current','mounted','saving','drafts','editorDrafts','scope','setDraft','setNotice','setError','setFeedback','setFieldError','itemErrorMessage','paymentErrorMessage','catalogErrorMessage','supplyErrorMessage','ItemError','draftSavedCopy','Platform','setUnconfirmedDraft','detachedCopy',js)(false,current,mounted,saving,drafts,drafts,{},()=>{},setNotice,setError,()=>{},()=>{},()=> 'storage error',()=> 'storage error',()=> 'storage error',()=> 'storage error',Error,()=> 'Borrador guardado',{OS:'web'},(v:unknown)=>state.unconfirmed=!!v,false) as (d:object)=>void;
  commit({id:1});pending[0].resolve();await flush();assert.match(state.notice,/guardado/);
  commit({id:2});assert.equal(state.notice,'');pending[1].reject();await flush();assert.equal(state.notice,'');assert.equal(state.error,'storage error');if(file.includes('CatalogScreen')||file==='PaymentsPanel.tsx'||file==='JobItemsPanel.tsx')assert.equal(state.unconfirmed,true);
  commit({id:3});commit({id:4});pending[2].reject();await flush();assert.equal(state.error,'');pending[3].resolve();await flush();assert.match(state.notice,/guardado/);assert.equal(state.error,'');if(file.includes('CatalogScreen')||file==='PaymentsPanel.tsx'||file==='JobItemsPanel.tsx')assert.equal(state.unconfirmed,false);
 });
}
for(const file of ['ServiceCatalogScreen.tsx','SupplyCatalogScreen.tsx']){
 test(`${file}: conflict transfers the unconfirmed capture to the protected copy`,async()=>{
  const source=readFileSync(new URL(file,import.meta.url),'utf8');
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let callback:ts.ArrowFunction|undefined;
  function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='commit'&&n.initializer&&ts.isArrowFunction(n.initializer))callback=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(callback);
  const js=ts.transpileModule(`const commit=${callback.getText(tree)}; return commit;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  class Conflict extends Error {code='OPERATION_PENDING';}
  let unconfirmed=false, copy:any=null, ready=true;
  const current={current:null as any}, mounted={current:true};
  const drafts={write:async()=>{throw new Conflict();}};
  const commit=new Function('current','mounted','editorDrafts','scope','copyScope','setDraft','setNotice','setError','setFieldError','setUnconfirmedDraft','setConflictCopy','setReady','setRestoreError','ItemError','draftSavedCopy','Platform','catalogErrorMessage','supplyErrorMessage',js)(current,mounted,drafts,{},'scope',()=>{},()=>{},()=>{},()=>{},(v:boolean)=>unconfirmed=v,(fn:any)=>copy=fn(copy),(v:boolean)=>ready=v,()=>{},Conflict,()=>'',{OS:'web'},()=>'',()=> '');
  const fields={name:'Copia'};commit({fields});assert.equal(unconfirmed,true);await flush();
  assert.equal(unconfirmed,false);assert.equal(ready,false);assert.deepEqual(copy,{scope:'scope',fields});
 });
}
test('estimate capture does not assert an unconfirmed save',()=>{
 const s=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(s,/Borrador guardado en este dispositivo\. Ocultar/);
 assert.match(s,/Si no se puede guardar en este dispositivo, verás un aviso/);
 assert.match(s,/No se pudo guardar el borrador en este dispositivo/);
});
test('adding an item protects an unconfirmed copy after recovery changes the current capture',()=>{
 const source=readFileSync(new URL('./JobItemsPanel.tsx',import.meta.url),'utf8');
 assert.match(source,/detachedCopy=!!unconfirmedDraft&&current\.current!==unconfirmedDraft/);
 assert.match(source,/useDetailCopyRegistration\(!!protectedText,protectedText\)/);
 assert.match(source,/if\(detachedCopy\)return/);
 assert.match(source,/disabled=\{busy \|\| !ready \|\| detachedCopy/);
 assert.match(source,/Guardar también en catálogo:/);
});
test('diagnosis failure is scoped to the active capture',()=>{
 const s=readFileSync(new URL('./DiagnosisPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/catch\(e=>\{if\(alive\.current&&current\.current===d\)\{if\(e instanceof ItemError&&e.code==='OPERATION_PENDING'\)conflict\(\);else setError\('No se pudo guardar el borrador/);
});
