import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
for (const file of ['./BusinessReportPanel.tsx', './CustomerTrackingPanel.tsx']) {
  test(`${file} has one passive general DataState inside Dialog.Content`, () => {
    const text = source(file), tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const contents: ts.JsxElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(tree) === 'Dialog.Content') contents.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(contents.length, 1);
    const alerts = contents[0].children.filter(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState');
    assert.equal(alerts.length, 1);
    const alert = alerts[0] as ts.JsxSelfClosingElement;
    assert.equal(alert.attributes.properties.length, 1);
    assert.equal(alert.attributes.properties[0].getText(tree), 'error={error}');
    assert.match(text, /error=\{resource.error\} onRetry=\{resource.retry\}/);
  });
}
test('report preserves privacy warnings, separate result and owner/busy guards', () => {
  const text = source('./BusinessReportPanel.tsx');
  assert.match(text, /No la compartas con clientes ni la guardes en un equipo público\./);
  assert.match(text, /No sirve para restaurar Supabase\. No se cambia ningún registro\./);
  assert.match(text, /error&&!confirm\?<Text accessibilityRole="alert"/);
  assert.match(text, /result\?<Text accessibilityLiveRegion="polite"/);
  assert.match(text, /owner\?<ActionButton/);
  assert.match(text, /if\(busy\)return/);
  assert.match(text, /Guardar copia JSON/);
});
test('tracking preserves identity, access warnings, intent and action guards', () => {
  const text = source('./CustomerTrackingPanel.tsx');
  assert.match(text, /<Text>\{asset\}<\/Text>/);
  assert.match(text, /Confirma que corresponde al cliente correcto antes de copiarlo\./);
  assert.match(text, /No elimina el trabajo ni afecta cuentas de usuarios\./);
  assert.match(text, /if\(lock.current\)return/);
  assert.match(text, /intent.current=null/);
  assert.match(text, /if\(confirm\)void run\(confirm\)/);
  assert.match(text, /\{confirm==='create'\?'Crear enlace':'Revocar enlaces'\}/);
});
