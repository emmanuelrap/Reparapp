import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
for (const file of ['./PaymentsPanel.tsx', './JobItemsPanel.tsx']) {
  test(`${file} adopts one passive general alert without new actions or field-feedback duplication`, () => {
    const text = source(file);
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const general: ts.JsxSelfClosingElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === 'DataState' && node.attributes.properties.some(prop =>
        ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'error' && prop.initializer?.getText(tree) === '{error}')) general.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(general.length, 1);
    assert.equal(general[0].attributes.properties.length, 1); // No retry/loading/empty or new handler.
    assert.doesNotMatch(text, /\{error\s*\?\s*<Text accessibilityRole="alert"/);
    assert.match(text, /notice\s*\?\s*<Text/);
    assert.ok(text.includes('restoreError'));
    assert.match(text, /<HelperText type="error" accessibilityRole="alert">\{feedback.message\}/);
    assert.match(text, /setError\(f\s*\?\s*''\s*:/); // Known field errors stay local; general message stays empty.
  });
}
