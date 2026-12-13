const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
class ItemError extends Error{constructor(code){super(code);this.code=code}}
for(const file of ['ServiceCatalogScreen.tsx','SupplyCatalogScreen.tsx'])test(`${file}: a late rejection preserves the earlier copy`,async()=>{
 const tree=ts.createSourceFile(file,fs.readFileSync(path.join(__dirname,file),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let commit;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='commit')commit=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(commit);
 const js=ts.transpileModule(`return (${commit.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let copy={scope:'scope',fields:{name:'primera'}};const current={current:null};
 const deps={current,mounted:{current:true},scope:{},copyScope:'scope',setUnconfirmedDraft(){},setDraft(){},setNotice(){},setError(){},setFieldError(){},setReady(){},setRestoreError(){},setConflictCopy(v){copy=typeof v==='function'?v(copy):v},editorDrafts:{async write(){throw new ItemError('OPERATION_PENDING')}},Platform:{OS:'web'},draftSavedCopy:()=>'',ItemError,catalogErrorMessage:()=>'',supplyErrorMessage:()=>''};
 new Function(...Object.keys(deps),js)(...Object.values(deps))({fields:{name:'tardía'}});await new Promise(r=>setImmediate(r));assert.equal(copy.fields.name,'primera');
});
