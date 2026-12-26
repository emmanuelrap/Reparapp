const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
class DomainError extends Error{constructor(code){super(code);this.code=code}}
test('a later reception draft conflict does not replace the first copy',async()=>{
 const tree=ts.createSourceFile('ReceiveScreen.tsx',fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let persist;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='persist')persist=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(persist);
 const js=ts.transpileModule(`return (${persist.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;let copy={name:'primera'};const value={fields:{name:'tardía'}};
 const deps={editorDrafts:{async write(){throw new DomainError('DRAFT_CONFLICT')}},session:{},mounted:{current:true},latest:{current:value},conflicted:{current:false},setConflictCopy(v){copy=typeof v==='function'?v(copy):v},setLoadError(){},setDraftStatus(){},setError(){},DomainError,errorMessage:()=>'',draftSavedCopy:()=>'',Platform:{OS:'web'}};
 await assert.rejects(new Function(...Object.keys(deps),js)(...Object.values(deps))(value));assert.equal(copy.name,'primera');
});
test('a conflict returned after reception unmount does not update another screen',async()=>{
 const tree=ts.createSourceFile('ReceiveScreen.tsx',fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let persist;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='persist')persist=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(persist);const js=ts.transpileModule(`return (${persist.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 let finish,started,updates=0;const begun=new Promise(r=>started=r),deferred=new Promise((_r,reject)=>finish=reject),mounted={current:true},value={fields:{name:'borrador ficticia'}};
 const deps={editorDrafts:{write(){started();return deferred}},session:{},mounted,latest:{current:value},conflicted:{current:false},setConflictCopy(){updates++},setLoadError(){updates++},setDraftStatus(){updates++},setError(){updates++},DomainError,errorMessage:()=>'',draftSavedCopy:()=>'',Platform:{OS:'web'}};
 const pending=new Function(...Object.keys(deps),js)(...Object.values(deps))(value);await begun;mounted.current=false;finish(new DomainError('DRAFT_CONFLICT'));await assert.rejects(pending);assert.equal(updates,0);
});
