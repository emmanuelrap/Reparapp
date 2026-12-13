const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

test('logout ignores duplicate activation until completion and permits a later retry',async()=>{
 const text=readFileSync(path.join(__dirname,'WorkshopApp.tsx'),'utf8');
 const tree=ts.createSourceFile('WorkshopApp.tsx',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let handler;
 function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='logout'&&ts.isArrowFunction(node.initializer))handler=node.initializer;ts.forEachChild(node,visit)}visit(tree);assert.ok(handler);
 const js=ts.transpileModule(`return ${handler.getText(tree)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 let release,calls=0,error='';
 const deferred=new Promise((_,reject)=>{release=reject});
 const logout=new Function('leaving','setLeaving','setLogoutError','signOut','logoutLock',js)(
  false,()=>{},value=>{error=value;},()=>{calls++;return calls===1?deferred:Promise.resolve();},{current:false});
 const first=logout(),duplicate=logout();assert.equal(calls,1);
 release(Error('fixture failure'));await Promise.all([first,duplicate]);assert.match(error,/No se pudo cerrar sesión/);
 await logout();assert.equal(calls,2);assert.equal(error,'');
});
