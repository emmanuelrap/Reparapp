import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
for(const file of ['ServiceEditor.tsx','MaterialEditor.tsx']){
 test(`${file}: autosave feedback belongs to the current draft`,async()=>{
  const source=readFileSync(new URL(file,import.meta.url),'utf8'),tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let fn:ts.ArrowFunction|undefined;
  function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='commit'&&n.initializer&&ts.isArrowFunction(n.initializer))fn=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(fn);
  const js=ts.transpileModule(`const commit=${fn.getText(tree)};return commit;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const queue:{resolve:()=>void;reject:()=>void}[]=[],current={current:null as object|null},mounted={current:true},state={notice:'',error:'',unconfirmed:null as object|null};
  const drafts={write:()=>new Promise<void>((resolve,reject)=>queue.push({resolve,reject:()=>reject(Error('storage'))}))};
  const commit=new Function('current','mounted','setDraft','setError','setNotice','setFeedback','setFieldError','editorDrafts','scope','itemErrorMessage','materialEditErrorMessage','setUnconfirmedDraft',js)(current,mounted,()=>{},(x:string)=>state.error=x,(x:string)=>state.notice=x,()=>{},()=>{},drafts,{},()=> 'storage error',()=> 'storage error',(x:object|null)=>state.unconfirmed=x) as (d:object)=>void;
  commit({v:1});queue[0].resolve();await flush();assert.match(state.notice,/guardado/);
  const second={v:2};commit(second);assert.equal(state.notice,'');queue[1].reject();await flush();assert.equal(state.notice,'');assert.equal(state.error,'storage error');assert.equal(state.unconfirmed,second);
  const fourth={v:4};commit({v:3});commit(fourth);queue[2].reject();await flush();assert.equal(state.error,'');assert.equal(state.unconfirmed,fourth);queue[3].resolve();await flush();assert.match(state.notice,/guardado/);assert.equal(state.error,'');assert.equal(state.unconfirmed,null);
 });
}
