import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
// Source guards complement the web keyboard check; they are not native runtime tests.
test('shared checkbox keeps native Paper and explicit web checked/mixed semantics', () => {
  const text = source('./CheckItem.tsx');
  assert.match(text, /Platform.OS !== 'web'.*Checkbox.Item/);
  assert.match(text, /role="checkbox" aria-label=\{accessibilityLabel\}/);
  assert.match(text, /aria-checked=\{status === 'indeterminate' \? 'mixed' : status === 'checked'\}/);
  assert.match(text, /disabled=\{disabled\} onPress=\{onPress\}/);
  assert.match(text, /aria-hidden=\{true\} pointerEvents="none"/);
  assert.match(text, /minHeight: layout.touchTarget/);
  assert.match(text, /event.key !== ' ' && event.key !== 'Spacebar'/);
  assert.match(text, /event.preventDefault\(\)/);
  assert.match(text, /!disabled && !event.repeat.*event.currentTarget.click\(\)/);
});
test('all four checkbox consumers use the shared control without changing selection owners', () => {
  for (const file of ['BusinessSettingsScreen', 'CustomerMessageScreen', 'JobEstimatesPanel', 'JobItemsPanel']) {
    const text = source(`./${file}.tsx`);
    assert.match(text, /import \{ CheckItem \} from '.\/CheckItem'/);
    assert.ok(!text.includes('<Checkbox.Item'));
  }
  assert.match(source('./JobEstimatesPanel.tsx'), /selected.includes\(i.id\)\?'checked':'unchecked'/);
  assert.match(source('./JobItemsPanel.tsx'), /onPress=\{\(\) => update\('saveTemplate', !draft.fields.saveTemplate\)\}/);
});
