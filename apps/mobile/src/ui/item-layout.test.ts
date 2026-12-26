import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('concept copy fits every repair business without changing supplier identifiers', () => {
  const options = source('./MaterialOptions.tsx');
  assert.match(options, /\['Negocio','Cliente'\]/);
  assert.match(options, /\['workshop','customer'\] as const/);
  assert.match(options, /onSupplyChange\(value\)/);
  const panel = source('./JobItemsPanel.tsx');
  assert.match(panel, /item.supplied_by === 'customer' \? 'Cliente' : 'Negocio'/);
  assert.ok(panel.includes('Inicia al entregar el trabajo, no al agregar el servicio.'));
  assert.ok(!panel.includes('Inicia al entregar el vehículo'));
});

test('new concept entry focuses its essential field only on web kind transitions', () => {
  const text = source('./JobItemsPanel.tsx');
  assert.match(text, /Platform.OS === 'web' && draft && !locked && !closed/);
  assert.match(text, /entryInput.current\?\.focus\(\);\s+\}, \[draft\?\.fields.kind\]\)/);
  assert.match(text, /inputRef=\{key === 'name' \? entryInput : undefined\}/);
  assert.match(source('./ItemInput.tsx'), /<FieldInput inputRef=\{inputRef\}/);
});

test('registered amounts stand apart from quantity and secondary material context', () => {
 const text=source('./JobItemsPanel.tsx');
 assert.match(text, /<Text variant="bodySmall">\{item.quantity_milli \/ 1000\} \{item.unit\}<\/Text>/);
 assert.match(text, /<Text variant="labelSmall">Importe<\/Text>/);
 assert.match(text, /<Text variant="titleMedium">\{total === null \? 'Pendiente' : money\(total\)\}<\/Text>/);
 assert.match(text, /<Text variant="bodySmall">\{materialStatusLabels\[item.material_status!\]\}/);
 assert.match(text, /<Text variant="labelSmall">Total registrado<\/Text><Text variant="titleLarge">\{money\(totals.total\)\}<\/Text>/);
 assert.match(text, /\{totals.pending\} \{totals.pending===1\?'concepto':'conceptos'\} con precio pendiente/);
 assert.match(text, /itemTotals\(resource.data.items\)/);
 assert.match(text, /Precio unitario: \{item.unit_price_cents === null/);
 assert.match(text, /Costo unitario interno: \{item.purchase_cost_cents === null/);
});

// Source guards supplement rendered checks; they do not prove native layout or CRUD.
test('requested services and registered concepts share separated record rows', () => {
  const reception = source('./ReceptionServices.tsx');
  assert.match(reception, /<RecordRow key=\{v.key\} title=/);
  assert.match(reception, /onChange\(values.filter\(x => x.key !== v.key\)\)/);
  const items = source('./JobItemsPanel.tsx');
  assert.match(items, /return <RecordRow title=\{item.name\}>/);
  assert.match(items, /lineTotal\(item\)/);
});

test('concept disclosure headings wrap and local discard retains serial cleanup', () => {
  const text = source('./JobItemsPanel.tsx');
  for (const title of ['Elegir servicio del catálogo', 'Compra y detalles (opcional)', 'Qué incluye este total']) {
    assert.ok(text.includes(`title="${title}" titleNumberOfLines={0}`));
  }
  assert.match(text, /visible=\{discardOpen\} focusReturnId=\{summaryHeadingId\} dismissable=\{!busy\}/);
  assert.match(text, /if \(saving.current \|\| current.current\?\.pending\) return/);
  assert.match(text, /saving.current = true; setBusy\(true\)/);
  assert.match(text, />Conservar borrador<\/ActionButton>/);
  assert.match(text, />Descartar borrador<\/ActionButton>/);
});

test('discarding a temporary concept points to a persistent locally identified section', () => {
  const text = source('./JobItemsPanel.tsx');
  assert.match(text, /const summaryHeadingId = useId\(\)/);
  assert.match(text, /title="Servicios e insumos" headingId=\{summaryHeadingId\}/);
  assert.match(source('./AppDialog.tsx'), /focusReturnId \? document.getElementById\(focusReturnId\) : null/);
  assert.match(source('./shared.tsx'), /nativeID=\{headingId\}/);
});

test('removing a requested service restores focus only after the record list updates', () => {
  const text = source('./ReceptionServices.tsx');
  assert.match(text, /if \(!returnToAdd.current\) return/);
  assert.match(text, /returnToAdd.current = false;\s+addTarget.current\?\.focus\(\);\s+\}, \[values\]\)/);
  assert.match(text, /if \(disabled\) return;\s+returnToAdd.current = true;\s+onChange\(values.filter/);
  assert.match(text, /touchableRef=\{addTarget as React.RefObject<View>\}/);
});
