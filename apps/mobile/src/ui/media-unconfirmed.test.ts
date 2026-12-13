import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

test('media metadata remains protected until its latest local edit is confirmed',async()=>{
 const source=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8'),tree=ts.createSourceFile('media.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let edit:ts.FunctionDeclaration|undefined;
 function visit(n:ts.Node){if(ts.isFunctionDeclaration(n)&&n.name?.text==='edit')edit=n;ts.forEachChild(n,visit);}visit(tree);assert.ok(edit);
 const js=ts.transpileModule(`${edit.getText(tree)};return edit;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const current={current:{caption:'Inicial',pending:null,prepared:null}},pending:{resolve:()=>void;reject:()=>void}[]=[];let held:any=null;
 const deps={current,copyActive:false,locked:{current:false},active:{current:true},scope:{},editorDrafts:{write:()=>new Promise<void>((resolve,reject)=>pending.push({resolve,reject:()=>reject(Error('storage'))}))},setUnconfirmedDraft(v:unknown){held=v;},setDraft(){},setDraftError(){},setError(){},reportConflict:()=>false,mediaMessage:()=>'',MediaError:class extends Error{}};
 const change=new Function(...Object.keys(deps),js)(...Object.values(deps)) as (p:object)=>void;
 change({caption:'Primera'});change({caption:'Segunda'});pending[0].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(held.caption,'Segunda');pending[1].reject();await new Promise(resolve=>setImmediate(resolve));assert.equal(held.caption,'Segunda');
 change({caption:'Tercera'});pending[2].resolve();await new Promise(resolve=>setImmediate(resolve));assert.equal(held,null);
 assert.match(source,/el archivo no se recupera en esta copia/);assert.match(source,/useDetailCopyRegistration\(!!protectedText,protectedText\)/);
});
