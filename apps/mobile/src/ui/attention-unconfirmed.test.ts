import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

test('reminder exit protection follows the latest local capture',async()=>{
 const source=readFileSync(new URL('./AttentionScreen.tsx',import.meta.url),'utf8'),tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let persist:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='persist'&&n.initializer&&ts.isArrowFunction(n.initializer))persist=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(persist);
 const js=ts.transpileModule(`return ${persist.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const pending:{resolve:()=>void;reject:()=>void}[]=[];let guarded=false;
 const deps={jobId:'job',scope:{},generation:{current:0},alive:{current:true},drafts:{write:()=>new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}))},setUnconfirmedDraft(v:boolean){guarded=v;},setDraftStatus(){},setDraftError(){},setDiscardError(){},setWriteConflict(){},draftSavedCopy:()=>'',Platform:{OS:'web'},ItemError:class extends Error{}};
 const save=new Function(...Object.keys(deps),js)(...Object.values(deps)) as (d:object)=>void;
 save({title:'Primero'});save({title:'Segundo'});pending[0].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,true);pending[1].reject();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,true);
 save({title:'Tercero'});pending[2].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,false);
 assert.match(source,/active=\{unconfirmedDraft\|\|!!previousCapture\}/);
 assert.match(source,/draftBlocked=blocked\|\|discardError\|\|writeConflict\|\|!!previousCapture/);
});
