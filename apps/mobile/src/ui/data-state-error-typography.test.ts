import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { typography } from '../theme/tokens';

const source = readFileSync(new URL('./components.tsx', import.meta.url), 'utf8');
test('DataState error alone uses the existing 14/20 typography and keeps alert semantics', () => {
  const tree = ts.createSourceFile('components.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let alert: ts.JsxElement | undefined;
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(tree) === 'Text' &&
      node.openingElement.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === 'accessibilityRole' && prop.initializer?.getText(tree) === '"alert"')) alert = node;
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(alert);
  assert.match(alert.getText(tree), /variant="bodySmall"/);
  assert.match(alert.getText(tree), /accessibilityLiveRegion="polite"/);
  assert.match(alert.getText(tree), /theme.colors.onErrorContainer/);
  assert.match(alert.getText(tree), /\{error\}/);
  assert.doesNotMatch(alert.getText(tree), /allowFontScaling|maxFontSizeMultiplier|onPress/);
  assert.equal(typography.bodySmall.fontSize, 14);
  assert.equal(typography.bodySmall.lineHeight, 20);
});

test('DataState keeps loading, empty gating and its existing read retry without added actions', () => {
  const body = source.slice(source.indexOf('export function DataState'), source.indexOf('export function workshopDate'));
  assert.match(body, /if \(!loading && !error && !empty\) return null/);
  assert.match(body, /loading && !\(error && onRetry\) \? <LoadingIndicator label="Consultando información"/);
  assert.match(body, /!loading && !error && empty/);
  assert.match(body, /error && onRetry \? <ActionButton mode="outlined" onPress=\{onRetry\} loading=\{loading\}>Reintentar/);
  assert.equal((body.match(/<ActionButton /g) ?? []).length, 1);
});
