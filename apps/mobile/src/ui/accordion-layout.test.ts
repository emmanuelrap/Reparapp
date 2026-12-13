import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('accordion names the task rather than decorative icons while preserving explicit context', () => {
  const text = source('./Accordion.tsx');
  assert.match(text, /props.accessibilityLabel \?\? \(typeof props.title === 'string' \? props.title : undefined\)/);
  assert.equal((text.match(/accessibilityLabel=\{accessibilityLabel\}/g) ?? []).length, 2);
});

// Guard public Paper composition; rendered keyboard/state checks are separate.
test('accordion keeps controlled ownership and only toggles uncontrolled visibility', () => {
  const text = source('./Accordion.tsx');
  assert.match(text, /useState\(expanded \?\? false\)/);
  assert.match(text, /const isExpanded = expanded \?\? localExpanded/);
  assert.match(text, /onPress\?\.\(event\);\s+if \(expanded === undefined\) setLocalExpanded\(value => !value\)/);
});
test('accordion bridges only its own web header and retains the native Paper path', () => {
  const text = source('./Accordion.tsx');
  assert.match(text, /if \(Platform.OS !== 'web'\) return <List.Accordion/);
  assert.match(text, /element.querySelector\('\[role="button"\]'\)\?\.setAttribute\('aria-expanded', String\(isExpanded\)\)/);
  assert.match(text, /ref=\{host\} collapsable=\{false\}/);
  assert.match(text, /titleNumberOfLines = 0/);
  assert.doesNotMatch(text, /document.querySelector|MutationObserver/);
});
test('concept and administration consumers share the disclosure without replacing callbacks', () => {
  for (const file of ['ReceptionServices.tsx', 'JobItemsPanel.tsx', 'ServiceEditor.tsx', 'MaterialEditor.tsx', 'BusinessLocationsScreen.tsx', 'BusinessSettingsScreen.tsx']) {
    const text = source(`./${file}`);
    assert.match(text, /import \{ Accordion \} from '.\/Accordion'/);
    assert.doesNotMatch(text, /List.Accordion/);
  }
});

test('all current UI accordions use the shared bridge and no group is silently migrated', () => {
  for (const file of readdirSync(new URL('.', import.meta.url)).filter(file => file.endsWith('.tsx') && file !== 'Accordion.tsx')) {
    const text = source(`./${file}`);
    assert.doesNotMatch(text, /List\.Accordion/, file);
    assert.doesNotMatch(text, /AccordionGroup/, file);
    if (text.includes('<Accordion ')) assert.match(text, /import \{ Accordion \} from '.\/Accordion'/, file);
  }
});
