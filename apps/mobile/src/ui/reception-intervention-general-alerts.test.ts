import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
for (const file of ['./ClaimInterventionsPanel.tsx', './ReceiveScreen.tsx']) {
  test(`${file} uses exactly one passive general DataState`, () => {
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
    assert.doesNotMatch(text, /\{error\s*\?\s*<Text accessibilityRole="alert"/);
  });
}
test('intervention keeps query, storage recovery and pending guards separate', () => {
  const text = source('./ClaimInterventionsPanel.tsx');
  assert.match(text, /error=\{resource.error\} onRetry=\{resource.retry\}/);
  assert.match(text, /storageError\?<View nativeID=\{storageId\}[^>]*><Text accessibilityRole="alert">\{storageError\}/);
  assert.match(text, /Recuperar intención guardada/);
  assert.match(text, /lock.current\|\|!ready\|\|storageError/);
  assert.match(text, /busy\|\|!!pending\|\|!ready\|\|!!storageError/);
});
test('reception keeps field routing, capture status, autosave and theme ownership', () => {
  const text = source('./ReceiveScreen.tsx');
  assert.match(text, /setError\(displayed \? '' : errorMessage\(e\)\)/);
  assert.match(text, /invalidField === field \?/);
  assert.match(text, /accessibilityLiveRegion="polite">\{draft.pending_request\?\'\':draftStatus\}/);
  assert.match(text, /if \(!draft \|\| completed.current \|\| busy \|\| loadError \|\| conflicted.current \|\| conflictCopy\) return/);
  assert.match(text, /void persist\(draft\).catch\(e => \{ if \(mounted\.current && latest\.current === draft\) setError\(errorMessage\(e\)\); \}\)/);
  assert.match(text, /\}, 400\)/);
  assert.match(text, /backgroundColor: theme.colors.background/);
  assert.match(text, /textColor=\{theme.colors.error\}/);
  assert.match(text, /const locked = busy \|\| Boolean\(draft.pending_request\)/);
});
