import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Source guards only: browser sessions establish the actual role-specific UI.
test('state labels are read-only content with optional semantic colors', () => {
  const text = source('./secondary-feedback.tsx');
  assert.match(text, /accessible accessibilityRole="text" accessibilityLabel=\{label\}/);
  assert.match(text, /colors\?\.background \?\? theme.colors.secondaryContainer/);
  assert.match(text, /colors\?\.foreground \?\? theme.colors.onSecondaryContainer/);
  assert.match(text, /accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/);
  assert.doesNotMatch(text, /onPress|Touchable|Button|Chip/);
});

test('job status keeps all semantic tokens without a disabled button', () => {
  const text = source('./components.tsx');
  assert.match(text, /const visual = jobStatusStyle\[status\]/);
  assert.match(text, /<StateLabel label=\{statusLabels\[status\]\} icon=\{visual.icon\} colors=\{visual\}/);
  assert.doesNotMatch(text, /<Chip/);
});

test('financial and access states are not mislabeled as actions', () => {
  for (const name of ['PaymentsPanel', 'JobEstimatesPanel', 'TeamScreen']) {
    assert.match(source(`./${name}.tsx`), /<StateLabel label=/);
    assert.doesNotMatch(source(`./${name}.tsx`), /<Chip/);
  }
  assert.match(source('./PaymentsPanel.tsx'), /<StateLabel label=\{balance.label\}/);
  assert.match(source('./JobEstimatesPanel.tsx'), /label=\{estimateStatuses\[e.response\?\.status\?\?'pending'\]\}/);
});

test('closed jobs and workers are offered budget consultation, not creation', () => {
  const text = source('./JobEstimatesPanel.tsx');
  assert.match(text, /!props.owner\|\|props.closed\?'Consultar presupuestos':'Consultar o crear presupuesto'/);
  assert.match(text, /setVisited\(true\);setOpen\(v=>!v\)/);
  assert.match(text, /importantForAccessibility=\{open\?'auto':'no-hide-descendants'\}/);
});

test('administration menu and team mutations retain their role restrictions', () => {
  const menu = source('./WorkshopApp.tsx'), team = source('./TeamScreen.tsx');
  for (const label of ['Equipo del negocio', 'Mi suscripción', 'Mis locales']) {
    const entry = menu.split('\n').find(line => line.includes(`entry('${label}'`));
    assert.ok(entry?.includes("workshop.role === 'owner'"), label);
  }
  assert.match(team, /if\(role!=='owner'\)throw new ItemError\('ACCESS_DENIED'\)/);
  assert.match(team, /m.role==='operator'&&m.is_active\?<ActionButton/);
  assert.match(team, /i.state==='pending'\?<ActionButton/);
});
