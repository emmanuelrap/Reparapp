const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, 'BusinessSectorPanel.tsx'), 'utf8');
const tree = ts.createSourceFile('BusinessSectorPanel.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let save;
function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'save') save = node.initializer; ts.forEachChild(node, visit); }
visit(tree); assert.ok(save);
const js = ts.transpileModule(`return ${save.getText(tree)};`, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;

for (const state of [{loading:true,error:''},{loading:false,error:'Consulta fallida'}]) {
  test(`sector save does not start while read is ${state.loading?'loading':'failed'}`, async () => {
    let busy = 0;
    const deps = {r:{data:{version:1},...state},value:'general',lock:{current:false},setBusy(){busy++;}};
    await new Function(...Object.keys(deps), js)(...Object.values(deps))();
    assert.equal(busy, 0); assert.equal(deps.lock.current, false);
  });
}
test('selector and action remain disabled until the current read settles', () => {
  assert.match(source, /locked=\{busy\|\|!!pending\|\|r\.loading\|\|!!r\.error\}/);
  assert.match(source, /disabled=\{r\.loading\|\|!!r\.error\|\|!pending/);
});
