const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
test('a late record draft conflict preserves the first scoped copy',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'RecordEditor.tsx'),'utf8'),tree=ts.createSourceFile('panel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let change;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='change')change=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(change);
 const js=ts.transpileModule(`return (${change.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let copy={scope:'scope',fields:{name:'Primera'}};
 const deps={copyActive:false,setUnconfirmedEdit(){},draft:{fields:{name:'Anterior'},pending:null},lock:{current:false},latest:{current:null},alive:{current:true},scope:{},copyScope:'scope',setDraft(){},setFieldError(){},setDraftError(){},setReady(){},setError(){},setConflictCopy(v){copy=typeof v==='function'?v(copy):v},editorDrafts:{async write(){throw {code:'OPERATION_PENDING'}}},recordError:()=>''};
 new Function(...Object.keys(deps),js)(...Object.values(deps))('name','Tardía');await new Promise(r=>setImmediate(r));assert.equal(copy.fields.name,'Primera');
});
