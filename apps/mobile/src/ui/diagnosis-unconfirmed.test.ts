import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

test('diagnosis protects the latest edit until local persistence is confirmed',async()=>{
 const source=readFileSync(new URL('./DiagnosisPanel.tsx',import.meta.url),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let change:ts.ArrowFunction|undefined;
 function visit(n:ts.Node){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='change'&&n.initializer&&ts.isArrowFunction(n.initializer))change=n.initializer;ts.forEachChild(n,visit);}visit(tree);assert.ok(change);
 const js=ts.transpileModule(`return ${change.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const current={current:null as any},pending:{resolve:()=>void;reject:()=>void}[]=[];let held:any=null;
 const deps={locked:false,ready:true,saving:{current:false},job:{version:1,diagnosis:null},current,alive:{current:true},scope:{},setDraft(){},setError(){},setReasonError(){},setLengthError(){},setNotice(){},setValidationAttempt(){},setUnconfirmedDraft(v:any){held=v;},editorDrafts:{write:()=>new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}))},draftSavedCopy:()=>'',Platform:{OS:'web'},ItemError:class extends Error{},conflict(){}};
 const edit=new Function(...Object.keys(deps),js)(...Object.values(deps)) as (v:object)=>void;
 edit({diagnosis:'Primero'});edit({diagnosis:'Segundo'});pending[0].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(held.diagnosis,'Segundo');
 pending[1].reject();await new Promise(resolve=>setImmediate(resolve));assert.equal(held.diagnosis,'Segundo');edit({diagnosis:'Tercero'});pending[2].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(held,null);
 assert.match(source,/useDetailCopyRegistration\(!!protectedText,protectedText\)/);
});
