import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Structural regression guards, not rendered UI or native accessibility tests.
test('record actions keep full names, descriptions and a shared touch target', () => {
  const text = source('./forms.tsx').split('export function RecordAction')[1].split('export function ChoiceCard')[0];
  assert.match(text, /title=\{label\} description=\{description\} titleNumberOfLines=\{0\} descriptionNumberOfLines=\{0\}/);
  assert.match(text, /accessibilityRole="button"/);
  assert.match(text, /accessibilityState=\{\{ disabled \}\} disabled=\{disabled\} onPress=\{onPress\}/);
  assert.match(text, /minHeight: layout.touchTarget/);
  assert.doesNotMatch(text, /numberOfLines=\{1\}|fetch|AsyncStorage|useEffect|setState/);
});

test('catalog selection preserves identity keys and existing guarded callbacks', () => {
  const reception = source('./ReceptionServices.tsx'), supply = source('./SupplyPicker.tsx');
  assert.match(reception, /<RecordAction key=\{t.id\} label=\{t.name\}/);
  assert.match(reception, /disabled=\{disabled \|\| values.length >= 20\} onPress=\{\(\) => add\(t\)\}/);
  assert.match(supply, /<RecordAction key=\{t.id\} label=\{t.name\}/);
  assert.match(supply, /disabled=\{disabled\} onPress=\{\(\)=>setSelected\(t\)\}/);
});

test('editing rows preserve readiness and closed-job guards', () => {
  for (const name of ['ServiceEditor', 'MaterialEditor']) {
    const text = source(`./${name}.tsx`);
    assert.match(text, /!draft&&ready&&!closed\?items.filter/);
    assert.match(text, /<RecordAction key=\{i.id\} label=\{i.name\}/);
    assert.match(text, /onPress=\{\(\)=>start\(i\)\}/);
  }
  assert.match(source('./ServiceEditor.tsx'), /disabled=\{locked\} onPress=\{\(\)=>\{if\(!saving.current&&!current.current\?\.pending&&!closed\)setTemplateChoice\(t\);\}\}/);
});

test('business choice separates the full name from its scoped role', () => {
  const choice = source('./WorkshopAccessSelector.tsx'), text = source('./WorkshopApp.tsx');
  assert.match(choice, /<RecordAction key=\{w.id\} label=\{w.name\} description=\{w.role==='owner'\?'Propietario':'Operador'\}/);
  assert.match(choice, /disabled=\{loading\|\|leaving\}/);
  assert.match(text, /accessibilityLabel="Ver ficha y equipos del cliente"/);
  assert.match(text, />Ver cliente y equipos<\/ActionButton>/);
});

test('long progressive selector headings are allowed to wrap', () => {
  for (const name of ['ReceptionServices', 'ServiceEditor', 'ReceiveScreen', 'RepairSectorPicker', 'TimezonePicker', 'SupplyPicker']) {
    assert.match(source(`./${name}.tsx`), /titleNumberOfLines=\{0\}/);
  }
  for (const name of ['RepairSectorPicker', 'TimezonePicker']) {
    assert.match(source(`./${name}.tsx`), /descriptionNumberOfLines=\{0\}/);
  }
});

test('password visibility action uses the shared target and retains its behavior', () => {
  const text = source('./LoginScreen.tsx');
  assert.match(text, /style=\{\{ width: layout.touchTarget, height: layout.touchTarget, margin: 0 \}\}/);
  assert.match(text, /accessibilityLabel=\{visible \? 'Ocultar contraseña' : 'Mostrar contraseña'\}/);
  assert.match(text, /onPress=\{\(\) => setVisible\(v => !v\)\} disabled=\{busy\}/);
});
