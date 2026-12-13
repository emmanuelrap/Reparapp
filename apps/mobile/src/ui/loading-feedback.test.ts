import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const component = read('./LoadingFeedback.tsx');
test('loading has one named busy status and a wrapping theme-based visible label', () => {
  assert.match(component, /accessibilityRole="progressbar" accessibilityLabel=\{label\}/);
  assert.match(component, /accessibilityState=\{\{ busy: true \}\} aria-busy accessibilityLiveRegion="polite"/);
  assert.match(component, /variant="bodySmall"/);
  assert.match(component, /flexShrink: 1/);
  assert.doesNotMatch(component, /numberOfLines|setTimeout|setInterval|Animated\./);
});
test('decorative glyph swaps the actual loop for a static shape in reduced motion', () => {
  assert.match(component, /reduced \? <View style=/);
  assert.match(component, /importantForAccessibility="no-hide-descendants"/);
  assert.match(component, /accessible=\{false\} aria-hidden/);
  assert.match(component, /: <ActivityIndicator size=\{size\} color=\{tint\}/);
  assert.match(read('./useReducedMotion.ts'), /AccessibilityInfo.addEventListener\('reduceMotionChanged', changed\)/);
  assert.match(read('./useReducedMotion.ts'), /return \(\) => subscription.remove\(\)/);
});
test('determinate progress preserves real values and removes transition duration when reduced', () => {
  assert.match(component, /<ProgressBar progress=\{progress\} accessibilityLabel=\{label\}/);
  assert.match(component, /scale: reduced \? 0 : theme.animation.scale/);
  assert.match(component, /aria-valuemin=\{0\} aria-valuemax=\{100\} aria-valuenow=\{Math.round\(progress \* 100\)\}/);
  assert.match(component, /progress: \{ height: spacing.xs \}/);
  assert.doesNotMatch(component, /indeterminate=|Math.random|\bnow: 100\b/);
});
test('standalone existing waits use the shared indicator with their original names', () => {
  for (const [file, label] of [
    ['./AuthConfirmationScreen.tsx', 'Validando confirmación'], ['./ReceiveScreen.tsx', 'Recuperando captura local'],
    ['./SupabaseAuthApp.tsx', 'Validando sesión'], ['./SupabaseAuthApp.tsx', 'Recuperando invitación'],
    ['../../App.tsx', 'Preparando datos ficticios'],
  ]) {
    assert.ok(read(file).includes(`LoadingIndicator ${label === 'Recuperando captura local' ? 'style={{ flex: 1 }} ' : ''}label="${label}"`));
    assert.doesNotMatch(read(file), /<ActivityIndicator/);
  }
});
test('button preserves busy/disabled, text, ref and caller icon; retry has no duplicate status spinner', () => {
  const source = read('./components.tsx');
  assert.match(source, /disabled=\{disabled \|\| loading\}/);
  assert.match(source, /disabled: !!\(disabled \|\| loading\), busy: !!loading/);
  assert.match(source, /loading=\{false\}/);
  assert.match(source, /<LoadingGlyph size=\{size\} color=\{color\} \/> : props.icon/);
  assert.match(source, /loading && !\(error && onRetry\)/);
  assert.match(source, /expanded: accessibilityState\?\.expanded, selected: accessibilityState\?\.selected, busy: !!loading/);
});
