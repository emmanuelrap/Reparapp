const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
test('a later diagnosis conflict preserves the earlier scoped copy',()=>{
 const source=fs.readFileSync(path.join(__dirname,'DiagnosisPanel.tsx'),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='conflict')node=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(node);
 const js=ts.transpileModule(`return (${node.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let copy={scope:'scope',draft:{diagnosis:'Primera copia'}};
 const deps={setUnconfirmedDraft(){},current:{current:{diagnosis:'Respuesta tardía'}},copyScope:'scope',setConflictCopy(v){copy=typeof v==='function'?v(copy):v},setDiscardOpen(){},setReady(){},setError(){}};
 new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.equal(copy.draft.diagnosis,'Primera copia');
 copy={scope:'otro',draft:{diagnosis:'Otra sesión'}};new Function(...Object.keys(deps),js)(...Object.values(deps))();assert.equal(copy.scope,'scope');assert.equal(copy.draft.diagnosis,'Respuesta tardía');
});
