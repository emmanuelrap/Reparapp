import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

for(const file of ['RecordEditor.tsx','BusinessSettingsScreen.tsx']){
 test(`${file}: close waits for the current capture and stays open on storage failure`,async()=>{
  const s=readFileSync(new URL(file,import.meta.url),'utf8'),tree=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let fn:ts.ArrowFunction|undefined;
  function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='closeWithDraft'&&n.initializer&&ts.isArrowFunction(n.initializer))fn=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(fn);
  const js=ts.transpileModule(`const closeWithDraft=${fn.getText(tree)};return closeWithDraft;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const current={name:'latest'},latest={current},lock={current:false},alive={current:true},state={busy:false,error:'',closed:0};let resolve!:()=>void,reject!:()=>void,seen:object|undefined;
  const drafts={write:(_scope:object,d:object)=>{seen=d;return new Promise<void>((ok,no)=>{resolve=ok;reject=()=>no(Error('storage'));});}};
  const close=new Function('copyActive','latest','lock','alive','setBusy','setError','drafts','editorDrafts','scope','onClose','recordError','settingsError','ready','ItemError','conflict','conflictCopy','copyScope','setExitCopyOpen','forgetSettingsCopy','setUnconfirmedEdit','setCloseWhenSaved',js)(false,latest,lock,alive,(x:boolean)=>state.busy=x,(x:string)=>state.error=x,drafts,drafts,{},()=>state.closed++,()=> 'storage error',()=> 'storage error',true,Error,()=>{},null,'scope',()=>{},()=>{},()=>{},()=>state.closed++) as ()=>Promise<void>;
  const first=close();assert.equal(seen,current);assert.equal(state.closed,0);assert.equal(state.busy,true);reject();await first;assert.equal(state.closed,0);assert.equal(state.error,'storage error');assert.equal(state.busy,false);
  const second=close();assert.equal(state.closed,0);resolve();await second;assert.equal(state.closed,1);assert.equal(state.busy,false);
  assert.match(s,/onPress=\{\(\)=>void closeWithDraft\(\)\}/);
 });
}
