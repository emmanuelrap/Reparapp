import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { colors, jobStatusStyle, layout, shape } from './tokens';

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map(value => {
    const channel = parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
test('theme A text pairs meet 4.5:1 without relying on large text', () => {
  const pairs = [
    [colors.onPrimary, colors.primary], [colors.text, colors.surface],
    [colors.text, colors.background], [colors.muted, colors.surface],
    [colors.muted, colors.surfaceVariant], [colors.onPrimaryContainer, colors.primaryContainer],
    [colors.muted, colors.background], [colors.primary, colors.surface],
    [colors.onSecondary, colors.secondary], [colors.onSecondaryContainer, colors.secondaryContainer],
    [colors.inverseOnSurface, colors.inverseSurface], [colors.inversePrimary, colors.inverseSurface],
    ...Object.values(colors.elevation).filter(color => color !== 'transparent').map(background => [colors.text, background]),
    [colors.error, colors.surface], [colors.onErrorContainer, colors.errorContainer],
    ...Object.values(jobStatusStyle).map(status => [status.foreground, status.background]),
  ];
  for (const [foreground, background] of pairs) {
    assert.ok(contrast(foreground, background) >= 4.5, `${foreground} / ${background}`);
  }
  assert.ok(contrast(colors.outline, colors.surface) >= 3);
});
test('shared controls retain usable targets and restrained corners', () => {
  assert.equal(layout.touchTarget, 48);
  assert.equal(shape.control, 12);
  assert.equal(shape.surface, 16);
  for (const status of Object.values(jobStatusStyle)) assert.ok(status.icon);
});
test('every navigation root uses the shared light adapter', () => {
  for (const path of ['../../App.tsx', '../ui/SupabaseAuthApp.tsx', '../ui/WorkshopApp.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(source.includes('theme={navigationTheme}'), path);
    assert.doesNotMatch(source, /useColorScheme|MD3DarkTheme|DarkTheme/);
    if (path.endsWith('/App.tsx')) assert.ok(source.includes('theme={paperTheme}'));
  }
});
