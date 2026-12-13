const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {rememberReceptionCopy,readReceptionCopy,forgetReceptionCopy}=require('../domain/reception-volatile-copy.ts');
const tree=ts.createSourceFile('ReceiveScreen.tsx',fs.readFileSync(path.join(__dirname,'ReceiveScreen.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let callback;
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(tree)==='discardCopy')callback=n.initializer;ts.forEachChild(n,visit)}visit(tree);assert.ok(callback);
const code=ts.transpileModule(`return (${callback.getText(tree)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('discarding the visible reception copy keeps a later copy visible and protected',()=>{
 const drafts={},session={actor_id:'actor',business_id:'business'},old={intake_reason:'Anterior'},newer={intake_reason:'Posterior'};let displayed=old,error='Antes de guardar, copia los datos que necesites y descarta la copia sin guardar.';
 rememberReceptionCopy(drafts,session,{fields:old});rememberReceptionCopy(drafts,session,{fields:newer});
 const deps={conflictCopy:old,drafts,session,forgetReceptionCopy,readReceptionCopy,setConflictCopy:v=>displayed=v,setError:f=>error=f(error)};
 new Function(...Object.keys(deps),code)(...Object.values(deps))();
 assert.deepEqual(displayed,newer);assert.deepEqual(readReceptionCopy(drafts,session),newer);assert.notEqual(error,'');
 deps.conflictCopy=newer;new Function(...Object.keys(deps),code)(...Object.values(deps))();
 assert.equal(displayed,null);assert.equal(readReceptionCopy(drafts,session),null);assert.equal(error,'');
});
