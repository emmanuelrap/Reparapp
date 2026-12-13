import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');

// Composition guards only: rendered label visibility is verified separately in web QA.
test('L01 forwards optional helper without replacing ItemInput value, error or interaction props',()=>{
 const input=source('./ItemInput.tsx');
 assert.match(input,/helper\?:string/);
 assert.match(input,/helper=\{helper\}/);
 for(const attribute of ['inputRef={inputRef}','validationAttempt={validationAttempt}','label={label}','value={value}',
  'onChangeText={onChange}','disabled={locked}',"keyboardType={decimal?'decimal-pad':'default'}",
  'multiline={multiline}','maxLength={maxLength}','message={error}'])assert.ok(input.includes(attribute),attribute);
 const panel=source('./JobItemsPanel.tsx');
 assert.match(panel,/maxLength = 2000, helper\?: string\) => <ItemInput/);
 assert.match(panel,/helper=\{helper\}/);
 for(const attribute of ['key={key}','label={label}',"inputRef={key === 'name' ? entryInput : undefined}",
  'value={draft!.fields[key]}','onChange={v => update(key, v)}','locked={locked}','decimal={decimal}',
  'maxLength={maxLength}',"multiline={['description','note','coverage','exclusions'].includes(key)}",
  'error={feedback?.field===key?feedback.message:undefined}'])assert.ok(panel.includes(attribute),attribute);
});

test('L01 material cost and purchase date keep limits and format in associated helpers',()=>{
 const panel=source('./JobItemsPanel.tsx');
 assert.ok(panel.includes("field('cost', 'Costo unitario', true, 14, 'Costo de compra interno, en MXN.')"));
 assert.ok(panel.includes("field('purchasedOn', 'Fecha de compra', false, 10, 'Formato: AAAA-MM-DD.')"));
 assert.ok(panel.includes("{draft.fields.kind === 'material' ? <>"));
 assert.ok(panel.includes("field('store', 'Tienda de compra', false, 200)"));
});

test('L01 price helper is material-only and preserves the service label and NULL/zero guidance',()=>{
 const panel=source('./JobItemsPanel.tsx');
 assert.ok(panel.includes("field('price', draft.fields.kind === 'service' ? 'Precio de mano de obra (MXN)' : 'Precio unitario', true, 14, draft.fields.kind === 'material' ? 'Precio al cliente, en MXN.' : undefined)"));
 assert.ok(panel.includes('Vacío: precio pendiente. 0: sin cargo registrado.'));
});

test('L01 reuses existing error-first helper association without adding validation or focus behavior',()=>{
 const forms=source('./forms.tsx');
 assert.ok(forms.includes('const feedback = message || helper;'));
 assert.ok(forms.includes("'aria-describedby': [describedBy, feedback ? feedbackId : undefined]"));
 assert.ok(forms.includes("accessibilityHint={message ? `${accessibilityHint ?? ''} ${message}`.trim() : accessibilityHint ?? helper}"));
 assert.ok(forms.includes("type={message ? 'error' : 'info'}"));
 assert.ok(forms.includes("if (message && !props.disabled && props.editable !== false)"));
});
