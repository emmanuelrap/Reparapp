import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
for (const file of ['./FollowupPanel.tsx', './JobEstimatesPanel.tsx']) {
  test(`${file} has one passive general DataState and preserves query error ownership`, () => {
    const text = source(file), tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const nodes: ts.JsxSelfClosingElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState' && node.attributes.properties.some(prop =>
        ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'error' && prop.initializer?.getText(tree) === '{error}')) nodes.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(nodes.length, 1);
    assert.equal(nodes[0].attributes.properties.length, 1);
    assert.doesNotMatch(text, /\{error\?<Text accessibilityRole="alert"/);
    assert.match(text, /error=\{resource.error\} onRetry=\{resource.retry\}/);
  });
}
test('followup retains field routing, restore/notice, read errors and pending capture guards', () => {
  const text = source('./FollowupPanel.tsx');
  assert.match(text, /setError\(f\?'':/);
  assert.match(text, /message=\{feedback\?\.field==='date'\?feedback.message:undefined\}/);
  assert.match(text, /:restoreError\} onRetry=\{\(\)=>setAttempt\(n=>n\+1\)\}/);
  assert.match(text, /notice\?<Text accessibilityLiveRegion="polite"/);
  assert.doesNotMatch(text, /Si aún no instalaste SQL 11/);
  assert.match(text, /busy\|\|!ready\|\|!!draft\?\.pending/);
});
test('estimate storage recovery and requested-service feedback remain separate from the general error', () => {
  const text = source('./JobEstimatesPanel.tsx');
  assert.match(text, /storageError\?<><Text accessibilityRole="alert">\{storageError\}/);
  assert.match(text, /Recuperar guardado pendiente/);
  assert.match(text, /setServiceError\(e instanceof DomainError/);
  assert.match(text, /errorField=\{serviceError\}/);
  assert.match(text, /setPending\(r\);setServiceFields\(fields\);setAdding\(fields.length>0\)/);
  assert.match(text, /visited\?<View.*display:'none'/);
});
