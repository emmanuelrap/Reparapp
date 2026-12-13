import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const source=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');
function harness(){
 const tree=ts.createSourceFile('JobEstimatesPanel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let fn:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='persistServices'&&n.initializer&&ts.isArrowFunction(n.initializer))fn=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(fn);
 const js=ts.transpileModule(`const persistServices=${fn.getText(tree)};return persistServices;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const tasks:{fields:object[];resolve:()=>void;reject:()=>void}[]=[],stored:object[][]=[];
 const journal={saveServices:(_scope:object,fields:object[])=>new Promise<void>((resolve,reject)=>tasks.push({fields,resolve:()=>{stored.push(fields);resolve();},reject:()=>reject(Error('unavailable'))}))};
 const epoch={current:1},sequence={current:0},state={error:'',saving:false,unconfirmed:null as object[]|null};
 const persist=new Function('serviceEpoch','serviceSequence','setServiceWriteError','setServiceSaving','journal','scope','detachedCopy','setUnconfirmedServices',js)(epoch,sequence,(x:string)=>state.error=x,(x:boolean)=>state.saving=x,journal,{},false,(x:object[]|null)=>state.unconfirmed=x) as (fields:object[])=>void;
 return {persist,tasks,stored,state,epoch};
}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
test('failed local save keeps current fields for retry instead of reading the older capture',async()=>{
 const h=harness(),fields=[{name:'latest'}];h.persist(fields);await flush();assert.equal(h.state.saving,true);h.tasks[0].reject();await flush();assert.match(h.state.error,/Reintenta sin salir/);assert.equal(h.state.saving,false);assert.equal(h.state.unconfirmed,fields);
 h.persist(fields);await flush();assert.equal(h.tasks[1].fields,fields);h.tasks[1].resolve();await flush();assert.equal(h.state.error,'');assert.equal(h.state.saving,false);assert.equal(h.state.unconfirmed,null);assert.deepEqual(h.stored,[fields]);
});
test('older completions and previous scope cannot report on the latest capture',async()=>{
 const h=harness(),latest=[{name:'second'}];h.persist([{name:'first'}]);h.persist(latest);await flush();h.tasks[0].reject();await flush();assert.equal(h.state.error,'');assert.equal(h.state.saving,true);assert.equal(h.state.unconfirmed,latest);h.tasks[1].resolve();await flush();assert.equal(h.state.saving,false);assert.equal(h.state.unconfirmed,null);
 h.persist([{name:'old scope'}]);await flush();h.epoch.current++;h.tasks[2].reject();await flush();assert.equal(h.state.error,'');
});
test('retry uses current fields without triggering initial journal recovery',()=>{
 assert.match(source,/onPress=\{\(\)=>persistServices\(serviceFields\)\}/);
 assert.match(source,/disabled=\{captureBlocked\}/);
 assert.match(source,/const blocked=captureBlocked\|\|serviceSaving/);
 assert.match(source,/onChange=\{fields=>\{setServiceFields\(fields\);persistServices\(fields\);\}\}/);
});
