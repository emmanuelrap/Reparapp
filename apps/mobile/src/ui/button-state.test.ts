import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { syncButtonState } from './button-state';

function target() {
  const attributes = new Map<string, string>();
  return { attributes, setAttribute: (name: string, value: string) => { attributes.set(name, value); },
    removeAttribute: (name: string) => { attributes.delete(name); } };
}
test('web button state updates the target and removes stale expanded/selected values', () => {
  const node = target();
  syncButtonState(node, { expanded: true, selected: false, busy: true });
  assert.equal(node.attributes.get('aria-expanded'), 'true');
  assert.equal(node.attributes.get('aria-pressed'), 'false');
  assert.equal(node.attributes.get('aria-busy'), 'true');
  syncButtonState(node, { expanded: false, busy: false });
  assert.equal(node.attributes.get('aria-expanded'), 'false');
  assert.equal(node.attributes.has('aria-pressed'), false);
  syncButtonState(node, { busy: false });
  assert.equal(node.attributes.has('aria-expanded'), false);
  assert.equal(node.attributes.get('aria-busy'), 'false');
});
test('Paper interop preserves caller touchable ref and stays web-only', () => {
  const text = readFileSync(new URL('./components.tsx', import.meta.url), 'utf8');
  assert.match(text, /const target = touchableRef \?\? internalTarget/);
  assert.match(text, /if \(Platform.OS !== 'web'\) return/);
  assert.match(text, /element instanceof HTMLElement\) syncButtonState\(element/);
  assert.match(text, /<Button \{\.\.\.props\} touchableRef=\{target as NonNullable<ComponentProps<typeof Button>\['touchableRef'\]>\} loading=\{false\} disabled=\{disabled \|\| loading\}/);
  assert.match(text, /icon=\{loading \? \(\{ size, color \}\) => <LoadingGlyph size=\{size\} color=\{color\} \/> : props.icon\}/);
});
test('action names preserve explicit context and use text instead of decorative icon glyphs', () => {
  const text = readFileSync(new URL('./components.tsx', import.meta.url), 'utf8');
  assert.match(text, /accessibilityLabel=\{props.accessibilityLabel \?\? \(typeof props.children === 'string' \? props.children : undefined\)\}/);
});
