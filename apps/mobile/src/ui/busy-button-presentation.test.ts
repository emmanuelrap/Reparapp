import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { colors } from '../theme/tokens';

const source = readFileSync(new URL('./components.tsx', import.meta.url), 'utf8');
function luminance(hex: string) {
  const values = hex.match(/[\da-f]{2}/gi)!.map(p => parseInt(p, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  return values[0] * .2126 + values[1] * .7152 + values[2] * .0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
test('busy presentation derives existing roles and leaves an idle caller theme untouched', () => {
  assert.match(source, /const colors = \{ \.\.\.theme.colors, \.\.\.props.theme\?\.colors \}/);
  assert.match(source, /const buttonTheme = loading && isModernButtonTheme\(props.theme\) \?/);
  assert.match(source, /return theme\?\.version !== 2 && theme\?\.isV3 !== false/);
  assert.match(source, /surfaceDisabled: colors.primaryContainer, onSurfaceDisabled: colors.onPrimaryContainer/);
  assert.match(source, /\} : props.theme/);
  assert.match(source, /theme=\{buttonTheme\}/);
});
test('the current process roles keep legible text and indicator contrast', () => {
  assert.ok(contrast(colors.onPrimaryContainer, colors.primaryContainer) >= 4.5);
  assert.ok(contrast(colors.onPrimaryContainer, colors.surface) >= 4.5);
  assert.ok(contrast(colors.primary, colors.surface) >= 3);
});
test('outlined loading alone gains a visible border before caller style overrides', () => {
  assert.match(source, /loading && props.mode === 'outlined' && \{ borderColor: colors.primary \}, style\]/);
  assert.doesNotMatch(source, /setTimeout|setInterval|opacity: loading|onPress=\{loading/);
});
