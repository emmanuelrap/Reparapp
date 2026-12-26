import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
test('payment entry focuses the essential field only on web action transitions', () => {
 const text=source('./PaymentsPanel.tsx');
 assert.match(text, /if\(Platform.OS==='web'&&routeActive.current&&document.activeElement===document.body&&draft&&!locked\)entryInput.current\?\.focus\(\);\},\[draft\?\.action\]\)/);
 assert.match(text, /<FieldInput inputRef=\{entryInput\} label="Importe recibido/);
 assert.match(text, /<FieldInput inputRef=\{entryInput\} label="Motivo de anulación/);
 assert.doesNotMatch(text, /entryInput.current\?\.focus\(\);\},\[draft\]/);
});
// Presentation guards, not financial transactions or native accessibility certification.
test('payment balance hierarchy preserves unknown values and credit direction', () => {
 const text=source('./PaymentsPanel.tsx');
 assert.match(text, /balance.balance!==null\?<RecordRow title=\{balance.balance<0\?'Saldo a favor':'Saldo pendiente'\}/);
 assert.match(text, /<Text variant="titleLarge">\{money\(balance.balance<0\?-balance.balance:balance.balance\)\}<\/Text>/);
 assert.match(text, /!balance.complete\?' · Incompleto'/);
 assert.match(text, /\{data.unpriced_count\} conceptos sin precio/);
 assert.match(text, /<InfoHint>Importes registrados actuales, no presupuesto aceptado\. Los pagos no cambian el estado del trabajo\.<\/InfoHint>/);
 assert.match(text, /balance=data\?paymentBalance\(data\):null/);
});
test('payment form clarifies received money and keeps normalization before confirmation', () => {
 const text = source('./PaymentsPanel.tsx');
 assert.match(text, /Esta acción no cobra una tarjeta ni hace una transferencia/);
 assert.match(text, /requestFor\(current.current\)/);
 assert.match(text, /setDialog\('save'\)/);
 assert.match(text, /accessibilityLabel=\{`\$\{method/);
 assert.match(text, /draft.method===method\?', seleccionado':''/);
});
test('payment history groups entries without dropping void ownership or provenance', () => {
 const text=source('./PaymentsPanel.tsx');
 assert.match(text, /data.entries.length===1\?'movimiento':'movimientos'/);
 assert.match(text, /map\(entry=><RecordRow key=\{entry.id\}/);
 assert.match(text, /owner&&!draft&&ready/);
 assert.match(text, /workshopDate\(entry.created_at,timezone\)/);
 assert.match(text, /entry.relates_to/);
});
test('material options announce their current selection and preserve callbacks', () => {
 const text=source('./MaterialOptions.tsx'), editor=source('./MaterialEditor.tsx');
 assert.match(text, /suppliedBy===value\?', seleccionado':''/);
 assert.match(text, /materialStatus===value\?', seleccionado':''/);
 assert.match(text, /onSupplyChange\(value\)/); assert.match(text, /onStatusChange\(value\)/);
 assert.match(editor, /!draft.pending\?<Accordion title="Otras opciones de edición"/);
 assert.match(editor, /if\(copyActive\|\|saving.current\|\|current.current\?\.pending\)return/);
});
test('estimate preparation initializes selection once, not whenever it is hidden or reopened', () => {
 const text=source('./JobEstimatesPanel.tsx');
 assert.match(text, /if\(!preparationStarted.current\)\{setSelected\(items.slice\(0,100\).map\(i=>i.id\)\);preparationStarted.current=true;\}setCreating\(!creating\)/);
 assert.match(text, /creating\?'Ocultar preparación'/);
 assert.match(text, /setCreating\(false\);preparationStarted.current=false/);
 assert.match(text, /if\(!lines.length\|\|lines.length>100\)/);
});

test('item capture announces discard only after local clear succeeds', () => {
 const text=source('./JobItemsPanel.tsx');
 assert.match(text, /drafts.discardIfUnchanged\(scope,current.current!\)/);
 assert.match(text, /Borrador descartada\. Los conceptos registrados no cambiaron\./);
});
