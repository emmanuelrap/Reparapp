import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

test('record navigation remains protected until the latest local edit is confirmed',async()=>{
 const source=readFileSync(new URL('./RecordEditor.tsx',import.meta.url),'utf8');
 const tree=ts.createSourceFile('RecordEditor.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let change:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='change'&&n.initializer&&ts.isArrowFunction(n.initializer))change=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(change);
 const js=ts.transpileModule(`return ${change.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const draft={fields:{name:'Inicial'},pending:null},latest={current:draft},pending:{resolve:()=>void;reject:()=>void}[]=[];let guarded=false;
 const deps={copyActive:false,draft,lock:{current:false},latest,alive:{current:true},scope:{},copyScope:'scope',setUnconfirmedEdit(v:boolean){guarded=v;},setDraft(){},setFieldError(){},setDraftError(){},setConflictCopy(){},setReady(){},setError(){},recordError:()=>'',editorDrafts:{write(){return new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}));}}};
 const edit=new Function(...Object.keys(deps),js)(...Object.values(deps)) as (key:string,value:string)=>void;
 edit('name','Primero');edit('name','Segundo');assert.equal(guarded,true);pending[0].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,true);
 pending[1].reject();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,true);
 edit('name','Tercero');pending[2].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(guarded,false);
 assert.match(source,/usePreventRemove\(copyActive\|\|unconfirmedEdit/);assert.match(source,/useUnsavedCopyUnloadGuard\(copyActive\|\|unconfirmedEdit\)/);
});
