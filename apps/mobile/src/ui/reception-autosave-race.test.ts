import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const source=readFileSync(new URL('./ReceiveScreen.tsx',import.meta.url),'utf8');
const tree=ts.createSourceFile('ReceiveScreen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function arrow(name:string){let result:ts.ArrowFunction|undefined;function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)===name&&n.initializer&&ts.isArrowFunction(n.initializer))result=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(result);return result.getText(tree);}
test('an older completed or failed write cannot report the newer capture saved or failed',async()=>{
 const current={current:null as object|null},mounted={current:true},callbacks:{resolve:()=>void;reject:()=>void}[]=[],status:string[]=[];
 const drafts={write:()=>new Promise<void>((resolve,reject)=>callbacks.push({resolve,reject:()=>reject(Error('failed'))}))};
 const js=ts.transpileModule(`const persist=${arrow('persist')};return persist;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const persist=new Function('forgetReceptionCopy','drafts','editorDrafts','session','latest','mounted','setDraftStatus','DomainError','conflicted','setLoadError','setError','errorMessage','draftSavedCopy','Platform',js)(()=>{},drafts,drafts,{},current,mounted,(s:string)=>status.push(s),class extends Error{}, {current:false},()=>{},()=>{},()=> 'storage',()=> 'Borrador guardado', {OS:'web'}) as (v:object)=>Promise<void>;
 const old={},newer={};current.current=old;const a=persist(old);current.current=newer;callbacks[0].resolve();await a;assert.deepEqual(status,[]);
 current.current=old;const b=persist(old);current.current=newer;callbacks[1].reject();await assert.rejects(b);assert.deepEqual(status,[]);
 const c=persist(newer);callbacks[2].resolve();await c;assert.match(status[0],/Borrador guardado/);
});
test('navigation freezes editing until the current snapshot is persisted',()=>{
 assert.match(source,/saving\.current = true; setBusy\(true\);\s*void persist\(latest\.current\)/);
 assert.match(source,/finally\(\(\) => \{ saving\.current = false; if \(mounted\.current\) setBusy\(false\); \}\)/);
 assert.match(source,/if \(locked \|\| saving\.current\) return;/);
});
