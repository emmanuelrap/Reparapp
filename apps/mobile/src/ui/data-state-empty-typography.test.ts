import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { typography } from '../theme/tokens';

const source = readFileSync(new URL('./components.tsx', import.meta.url), 'utf8');
const tree = ts.createSourceFile('components.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function emptyText() {
  const found: ts.JsxElement[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(tree) === 'Text' &&
      node.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(tree) === 'empty')) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.equal(found.length, 1);
  return found[0].getText(tree);
}

test('the shared empty message uses the principal 16/24 Paper typography', () => {
  assert.match(emptyText(), /variant="bodyLarge"/);
  assert.deepEqual(typography.bodyLarge, { fontSize: 16, lineHeight: 24 });
});

test('empty content stays complete, theme-colored and noninteractive', () => {
  const text = emptyText();
  assert.match(text, /theme.colors.onSurfaceVariant/);
  assert.match(text, /textAlign: 'center'/);
  assert.doesNotMatch(text, /numberOfLines|ellipsizeMode|allowFontScaling|maxFontSizeMultiplier|onPress|fontSize|lineHeight|height:/);
  assert.match(source, /!loading && !error && empty \?/);
});
