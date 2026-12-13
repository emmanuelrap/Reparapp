import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Structural guards complement browser checks, not native keyboard or server CRUD.
test('essential reception inputs advance focus without submitting the reception', () => {
  const text = source('./ReceiveScreen.tsx');
  assert.match(text, /onSubmitEditing=\{\(\) => \(descriptionInput.current \?\? reasonInput.current\)\?\.focus\(\)\}/);
  assert.match(text, /onSubmitEditing=\{\(\) => reasonInput.current\?\.focus\(\)\}/);
  assert.equal((text.match(/returnKeyType="next" submitBehavior="submit"/g) ?? []).length, 2);
  assert.match(text, /label="Motivo de ingreso \*" multiline/);
  assert.doesNotMatch(text, /onSubmitEditing=\{[^}]*save\(/);
});

test('reception modes announce selection while keeping existing locks', () => {
  const text = source('./ReceiveScreen.tsx');
  for (const mode of ['customerMode', 'vehicleMode']) {
    for (const value of ['existing', 'new']) assert.ok(text.includes(`accessibilityLabel={draft.fields.${mode} === '${value}' ?`));
  }
  assert.match(text, /disabled=\{locked \|\| !effectiveCustomerId\}/);
  assert.match(text, /onPress=\{\(\) => navigation.goBack\(\)\}/);
  assert.match(text, /onPress=\{\(\) => conflictCopy \? warnCopyAction\([\s\S]*?\) : setDialog\('discard'\)\}/);
});

test('reference price helper belongs to the optional service field, not a required price rule', () => {
  const text = source('./ReceptionServices.tsx');
  assert.match(text, /helper="Vacío: pendiente. 0: sin cargo."/);
  assert.match(text, /newRequestedService\(uuid\(\)\)/);
  assert.match(text, /disabled \|\| values.length >= 20/);
  assert.match(text, /onChange\(values.filter\(x => x.key !== v.key\)\)/);
});

test('secondary service recovery options preserve confirmation and pending guard', () => {
  const text = source('./ServiceEditor.tsx');
  assert.match(text, /!draft.pending\?<Accordion title="Otras opciones de edición"/);
  const primary = text.indexOf("'Guardar cambios'"), options = text.indexOf('title="Otras opciones de edición"');
  assert.ok(primary > 0 && primary < options);
  assert.match(text, /setDialog\('reload'\)/);
  assert.match(text, /setDialog\('discard'\)/);
  assert.match(text, /draft.pending\?'Reintentar edición':'Guardar cambios'/);
});

test('discard confirmation replaces stale saved-draft feedback only after local clear succeeds', () => {
  const text = source('./ServiceEditor.tsx');
  assert.match(text, /editorDrafts.discardIfUnchanged\(scope,current.current!\)/);
  assert.match(text, /Edición descartada\. El servicio registrado no cambió\./);
});
