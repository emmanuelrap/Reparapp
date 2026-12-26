import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';import ts from 'typescript';
test('invitation retries a failed local capture without reloading older data',()=>{
 const source=readFileSync(new URL('./WorkerInvitationScreen.tsx',import.meta.url),'utf8');const tree=ts.createSourceFile('screen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let retry:ts.ArrowFunction|undefined;function visit(n:ts.Node){if(ts.isJsxSelfClosingElement(n)&&n.tagName.getText(tree)==='DataState'&&n.getText(tree).includes('draftError||error')){const attr=n.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText(tree)==='onRetry');if(attr&&ts.isJsxAttribute(attr)&&attr.initializer&&ts.isJsxExpression(attr.initializer)&&attr.initializer.expression&&ts.isArrowFunction(attr.initializer.expression))retry=attr.initializer.expression;}ts.forEachChild(n,visit);}visit(tree);assert.ok(retry);
 const js=ts.transpileModule(`return (${retry.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let attempts=0;let saved:object|null=null;const current={name:'Borrador actual',pending:null};
 const run=(draftError:string,draft:object|null)=>new Function('draftError','draft','setDraft','setAttempt',js)(draftError,draft,(v:object)=>{saved=v;},(fn:(v:number)=>number)=>{attempts=fn(attempts);})();
 run('fallo local',current);assert.deepEqual(saved,current);assert.notEqual(saved,current);assert.equal(attempts,0);
 run('',current);assert.equal(attempts,1);run('fallo local',null);assert.equal(attempts,2);
});
