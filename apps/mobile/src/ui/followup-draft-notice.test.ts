import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// Execute the actual commit callback with controlled storage completions, without remote services.
function harness() {
 const source=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 const tree=ts.createSourceFile('FollowupPanel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let callback:ts.ArrowFunction|undefined;
 function visit(node:ts.Node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='commit'&&node.initializer&&ts.isArrowFunction(node.initializer))callback=node.initializer;ts.forEachChild(node,visit);}
 visit(tree);assert.ok(callback);
 const js=ts.transpileModule(`const commit=${callback.getText(tree)}; return commit;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const pending:{resolve:()=>void;reject:()=>void}[]=[];
 const state={notice:'',error:'',draft:null as object|null,unconfirmed:null as object|null};
 const current={current:null as object|null},mounted={current:true};
 const drafts={write:()=>new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}))};
 const commit= new Function('current','mounted','editorDrafts','scope','setDraft','setNotice','setError','setFeedback','draftSavedCopy','Platform','setUnconfirmedDraft',js)(current,mounted,drafts,{},(v:object)=>state.draft=v,(v:string)=>state.notice=v,(v:string)=>state.error=v,()=>{},()=> 'Borrador guardado',{OS:'web'},(v:object|null)=>state.unconfirmed=v) as (d:object)=>void;
 return {commit,pending,state};
}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
test('only the latest confirmed followup releases its exit protection',async()=>{
 const {commit,pending,state}=harness(),first={date:'2026-11-01'},second={date:'2026-11-02'};
 commit(first);commit(second);pending[0].resolve();await flush();assert.equal(state.unconfirmed,second);
 pending[1].reject();await flush();assert.equal(state.unconfirmed,second);
 commit(second);pending[2].resolve();await flush();assert.equal(state.unconfirmed,null);
});
test('a failed later capture cannot retain the earlier saved notice',async()=>{
 const h=harness();h.commit({date:'first'});h.pending[0].resolve();await flush();
 assert.match(h.state.notice,/guardado/);
 h.commit({date:'second'});assert.equal(h.state.notice,'');h.pending[1].reject();await flush();
 assert.equal(h.state.notice,'');assert.match(h.state.error,/No se pudo guardar/);
});
test('a late failure for an older capture cannot override the newer successful one',async()=>{
 const h=harness();h.commit({date:'first'});h.commit({date:'second'});
 h.pending[0].reject();await flush();assert.equal(h.state.error,'');
 h.pending[1].resolve();await flush();assert.match(h.state.notice,/guardado/);assert.equal(h.state.error,'');
});
