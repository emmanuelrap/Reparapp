import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

for (const file of ['./ServiceCatalogScreen.tsx', './SupplyCatalogScreen.tsx']) {
  test(`${file} shares only the passive general alert and preserves other feedback owners`, () => {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const general: ts.JsxSelfClosingElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState' && node.attributes.properties.some(prop =>
        ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'error' && prop.initializer?.getText(tree) === '{error}')) general.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(general.length, 1);
    assert.equal(general[0].attributes.properties.length, 1);
    assert.doesNotMatch(text, /\{error\?<Text accessibilityRole="alert"/);
    assert.match(text, /notice\?<Text accessibilityLiveRegion="polite"/);
    assert.match(text, /error=\{restoreError\} onRetry=\{\(\)=>setAttempt/);
    assert.match(text, /error=\{resource.error\} onRetry=\{resource.retry\}/);
    assert.match(text, /error=\{fieldError===k\?fieldMessages\[k\]:undefined\}/);
    assert.match(text, /if\(field\)\{setFieldError\(field\);.*\}else setError\(/);
    assert.match(text, /setBusy\(true\);setError\(''\);setNotice\(''\);setFieldError\(null\)/);
    assert.match(text, /document.getElementById\(headingId\)\?\.focus\(\)/);
  });
}
