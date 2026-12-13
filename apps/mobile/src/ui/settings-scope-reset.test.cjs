const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'BusinessSettingsScreen.tsx'),'utf8'),tree=ts.createSourceFile('BusinessSettingsScreen.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let wrapper;
function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.getText(tree)==='BusinessSettingsScreen')wrapper=n;ts.forEachChild(n,visit)}visit(tree);assert.ok(wrapper);
test('settings screen state is isolated by actor and business',()=>{const code=wrapper.getText(tree);assert.match(code,/BusinessSettingsContent key=\{JSON\.stringify\(\[props\.scope\.actorId,props\.scope\.businessId\]\)\}/);assert.match(code,/\.\.\.props/);});
