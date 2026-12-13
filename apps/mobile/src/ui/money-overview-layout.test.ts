import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('./workspace.tsx', import.meta.url), 'utf8');
test('balance reserves readable space before secondary totals wrap', () => {
  assert.match(source, /moneyText: \{ flex: 1, flexBasis: '50%', minWidth: 0, gap: spacing.xs \}/);
  assert.match(source, /money: \{ flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap'/);
  assert.match(source, /moneyTotals: \{ maxWidth: '100%'/);
});
test('financial layout keeps full text and theme scaling without hiding overflow', () => {
  const summary = source.slice(source.indexOf('export function MoneyOverview'), source.indexOf('export const visual'));
  assert.doesNotMatch(summary, /numberOfLines|maxFontSizeMultiplier|allowFontScaling|overflow: 'hidden'|fontSize:|height:/);
  assert.match(summary, /<View style=\{visual.moneyText\}>/);
  assert.match(summary, /<View style=\{visual.moneyTotals\}>/);
});
