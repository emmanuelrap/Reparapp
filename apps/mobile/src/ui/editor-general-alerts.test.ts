import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
for (const file of ['./ServiceEditor.tsx', './MaterialEditor.tsx']) {
  test(`${file} uses one passive DataState general alert without changing capture feedback`, () => {
    const text = source(file), tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const general: ts.JsxSelfClosingElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState' && node.attributes.properties.some(prop =>
        ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'error' && prop.initializer?.getText(tree) === '{error}')) general.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(general.length, 1);
    assert.equal(general[0].attributes.properties.length, 1);
    assert.doesNotMatch(text, /\{error\s*\?\s*<Text accessibilityRole="alert"/);
    assert.match(text, /notice\?<Text accessibilityLiveRegion="polite"/);
    assert.ok(text.includes('error={restoreError}'));
    assert.match(text, /validationAttempt=\{validationAttempt\}/);
    assert.match(text, /draft\?\.pending/);
  });
}
test('editor field errors keep their existing routing rather than adding a general error', () => {
  const service = source('./ServiceEditor.tsx'), material = source('./MaterialEditor.tsx');
  assert.match(service, /setFeedback\(f\);.*setError\(f\?'':/);
  assert.match(service, /error=\{feedback\?\.field===key\?feedback.message:undefined\}/);
  assert.match(material, /if\(field\)\{setFieldError\(field\);/);
  assert.match(material, /else setError\(/);
  assert.match(material, /error=\{fieldError===key\?validationMessages\[key\]:undefined\}/);
});
