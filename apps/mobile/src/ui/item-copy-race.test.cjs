const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
for(const file of ['ServiceEditor.tsx','MaterialEditor.tsx'])test(`${file}: a later rejection preserves an earlier copy`,async()=>{
 const tree=ts.createSourceFile(file,fs.readFileSync(path.join(__dirname,file),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let commit;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='commit')commit=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(commit);
 const js=ts.transpileModule(`return (${commit.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let copy={scope:'scope',draft:{fields:{name:'primera'}}};const current={current:null};
 const deps={setUnconfirmedDraft(){},current,mounted:{current:true},scope:{},copyScope:'scope',setDraft(){},setNotice(){},setError(){},setFeedback(){},setFieldError(){},setDialog(){},setReady(){},setRestoreError(){},setConflictCopy(v){copy=typeof v==='function'?v(copy):v},editorDrafts:{async write(){throw {code:'OPERATION_PENDING'}}},itemErrorMessage:()=>'',materialEditErrorMessage:()=>''};
 new Function(...Object.keys(deps),js)(...Object.values(deps))({fields:{name:'tardía'}});await new Promise(r=>setImmediate(r));assert.equal(copy.draft.fields.name,'primera');
});
