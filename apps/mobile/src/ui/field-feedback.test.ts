import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { emptyItem, ItemError, itemRequest } from '../domain/job-items';
import { FollowupError } from '../domain/job-followup';
import { normalizePayment } from '../domain/job-payments';
import { itemFieldFeedback, paymentFieldFeedback, followupFieldFeedback, serviceFeedbackFields } from './field-feedback';

const id='00000000-0000-4000-8000-000000000001';
const source=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');
test('item feedback maps UI and API aliases to the same field',()=>{
 for(const [api,ui] of [['unit_price_cents','price'],['quantity_milli','quantity'],['purchase_cost_cents','cost'],['purchased_on','purchasedOn'],['warranty_months','warrantyMonths'],['warranty_coverage','coverage']] as const){
  const f=itemFieldFeedback(new ItemError('VALIDATION_ERROR',api));assert.equal(f?.field,ui);assert.ok(f?.message);
 }
});
test('domain validation errors reach the field without modifying partial input',()=>{
 const input={...emptyItem('service'),name:'Prueba',price:'1.999'};const copy={...input};
 assert.throws(()=>itemRequest(input,id,id,id),e=>itemFieldFeedback(e)?.field==='price');
 assert.deepEqual(input,copy);
});
test('unknown and uncertain errors remain general, not field feedback',()=>{
 for(const e of [new Error('offline'),new ItemError('INVALID_DATA','price'),new ItemError('STORAGE_ERROR','note'),new ItemError('VALIDATION_ERROR','operation_key')]){
  assert.equal(itemFieldFeedback(e),null);assert.equal(paymentFieldFeedback(e),null);assert.equal(followupFieldFeedback(e),null);
 }
});
test('service feedback does not hide an error behind a field absent from the operational editor',()=>{
 assert.equal(itemFieldFeedback(new ItemError('VALIDATION_ERROR','description'),serviceFeedbackFields),null);
 assert.equal(itemFieldFeedback(new ItemError('VALIDATION_ERROR','unit_price_cents'),serviceFeedbackFields)?.field,'price');
 assert.equal(itemFieldFeedback(new ItemError('VALIDATION_ERROR','suppliedBy'))?.field,'suppliedBy');
});
test('payment positive amount and date have local actionable feedback',()=>{
 const request={business_id:id,job_id:id,operation_key:id,action:'record',amount_cents:0,paid_on:'2026-10-08',method:null,note:null};
 assert.throws(()=>normalizePayment(request),e=>paymentFieldFeedback(e)?.field==='amount');
 assert.throws(()=>normalizePayment({...request,amount_cents:100,paid_on:'2026-02-30'}),e=>paymentFieldFeedback(e)?.field==='date');
 assert.match(paymentFieldFeedback(new ItemError('VALIDATION_ERROR','reason'))!.message,/motivo/);
});
test('estimate and actual delivery feedback retain different calendar constraints',()=>{
 assert.match(followupFieldFeedback(new FollowupError('VALIDATION_ERROR','planned_delivery_date'))!.message,/o déjala vacía/);
 assert.match(followupFieldFeedback(new FollowupError('VALIDATION_ERROR','delivered_on'))!.message,/entre la recepción/);
 assert.equal(followupFieldFeedback(new FollowupError('INVALID_TRANSITION')),null);
});
test('optional errors expand their own section and keep controlled visibility while corrected',()=>{
 for(const name of ['./ServiceEditor.tsx','./JobItemsPanel.tsx']){
  assert.match(source(name),/setWarrantyOpen\(true\)/);assert.match(source(name),/expanded=\{warrantyOpen\}/);
  assert.match(source(name),/errorMessage=\{feedback\?\.field==='note'/);
 }
 assert.match(source('./BusinessSettingsScreen.tsx'),/setTemplatesOpen\(true\)/);
 assert.match(source('./BusinessSettingsScreen.tsx'),/expanded=\{templatesOpen\}/);
});
test('fields and choices keep labels, errors and adaptive intrinsic width',()=>{
 const text=source('./forms.tsx');
 assert.match(text,/accessibilityLabel=\{accessibilityLabel/);assert.match(text,/announceForAccessibility\(message\)/);
 assert.match(text,/flexWrap: 'wrap'/);assert.match(text,/maxWidth: '100%'/);assert.match(text,/isValidElement\(child\)/);
 assert.match(text,/accessibilityState=\{\{ selected, disabled/);
 assert.match(text,/message && !props.disabled && props.editable !== false/);
 assert.doesNotMatch(text,/allowFontScaling=\{false\}|fetch\(/);
});
test('field feedback uses readable theme type without limiting font scaling',()=>{
 const text=source('./forms.tsx');
 assert.match(text,/maxFontSizeMultiplier=\{0\}/);
 assert.match(text,/style=\{\[theme.fonts.bodySmall, style\]\}/);
 assert.match(text,/<FieldFeedback nativeID=\{feedbackId\}/);
 assert.match(text,/nativeID=\{feedbackId\}/);
 assert.match(text,/accessibilityRole=\{message \? 'alert' : undefined\}/);
 assert.doesNotMatch(text,/allowFontScaling=\{false\}|fontSize:\s*12/);
});

test('editable field errors reveal their label and feedback together on web',()=>{
 const text=source('./forms.tsx');
 assert.match(text,/message && !props.disabled && props.editable !== false/);
 assert.match(text,/input.current\?\.focus\(\);\s*if \(Platform.OS === 'web'\)/);
 assert.match(text,/element.scrollIntoView\(\{ block: 'nearest', inline: 'nearest' \}\)/);
 assert.match(text,/<View ref=\{fieldContainer\} style=\{formStyles.field\}>/);
 assert.doesNotMatch(text,/behavior: 'smooth'|window.scrollTo|setTimeout/);
});

test('service edit entry focuses the name on web without refocusing every draft change',()=>{
 const text=source('./ServiceEditor.tsx'),input=source('./ItemInput.tsx');
 assert.match(text,/Platform.OS==='web'&&routeActive.current&&document.activeElement===document.body&&available&&draft&&!draft.pending&&!closed/);
 assert.match(text,/\[draft\?\.itemId,closed,available\]/);
 assert.match(text,/inputRef=\{key==='name'\?nameInput:undefined\}/);
 assert.match(input,/<FieldInput inputRef=\{inputRef\}/);
});

test('hiding estimates keeps the initialized capture owner mounted',()=>{
 const text=source('./JobEstimatesPanel.tsx');
 assert.match(text,/visited\?<View/);assert.match(text,/!open&&\{display:'none'\}/);
 assert.match(text,/accessibilityElementsHidden=\{!open\}/);
 assert.doesNotMatch(text,/open\?<Estimates/);
});

test('reception optional validation opens the editable group without replacing draft ownership',()=>{
 const text=source('./ReceiveScreen.tsx');
 assert.match(text,/setContactOpen\(true\)/);assert.match(text,/expanded=\{contactOpen\}/);
 assert.match(text,/setAssetOpen\(true\)/);assert.match(text,/expanded=\{assetOpen\}/);
 assert.match(text,/setError\(displayed \? '' : errorMessage\(e\)\)/);
 assert.match(text,/latest.current = next; setDraft\(next\)/);
 assert.doesNotMatch(text,/Buscar (veh[ií]culo|equipo)/);
});

test('reminder unknown or recovered validation keeps a general warning',()=>{
 const text=source('./AttentionScreen.tsx');
 assert.match(text,/r.action==='create'&&!pending/);
 assert.match(text,/\['title','date'\]\.includes\(e.field\?\?''\)/);
 assert.match(text,/Revisa los datos del recordatorio antes de reintentar/);
});

test('record and settings editors only suppress general feedback for rendered fields',()=>{
 assert.match(source('./BusinessSettingsScreen.tsx'),/Object.hasOwn\(settingsLimits,e.field\)/);
 assert.match(source('./RecordEditor.tsx'),/e.field==='internal_note'\|\|Object.hasOwn\(labels,e.field\)/);
 assert.match(source('./JobItemsPanel.tsx'),/feedback\?\.field==='suppliedBy'\|\|feedback\?\.field==='materialStatus'/);
 assert.match(source('./FollowupPanel.tsx'),/mapped.field==='reason'&&requiresTransitionReason\(active.base.status,active.status\)/);
});


test('selector and standalone feedback adopt the shared readable Paper wrapper',()=>{
 for (const file of ['BusinessLocationsScreen.tsx','MaterialEditor.tsx','OwnerSetupScreen.tsx','PaymentsPanel.tsx','ReceptionServices.tsx','RepairSectorPicker.tsx','JobItemsPanel.tsx','ReceiveScreen.tsx','WarrantyClaimsPanel.tsx']) {
  const text=source('./'+file);
  assert.match(text,/FieldFeedback as HelperText/);
  assert.doesNotMatch(text,/import \{[^}]*\bHelperText\b[^}]*\} from 'react-native-paper'/);
 }
});


test('attention entry focuses its own neutral web heading without refocusing local edits',()=>{
 const text=source('./AttentionScreen.tsx');
 const hook=source('./useRouteHeading.ts');
 assert.match(text,/const headingId=useRouteHeading\(\)/);
 assert.match(hook,/const headingId=useId\(\)/);
 assert.match(hook,/Platform.OS==='web'\)document.getElementById\(headingId\)\?\.focus\(\)/);
 assert.match(hook,/\},\[headingId\]\)/);
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Avisos y recordatorios"/);
 assert.doesNotMatch(text,/querySelector\(|setTimeout|behavior: 'smooth'/);
});


test('web multiline labels stay outside the scrolling textarea while native Paper labels remain',()=>{
 const text=source('./forms.tsx').split('export function FieldInput')[1].split('export function FormFields')[0];
 assert.match(text,/separateLabel = Platform.OS === 'web' && !!props.multiline && typeof label === 'string'/);
 assert.match(text,/separateLabel \? <Text variant="bodySmall"/);
 assert.match(text,/label=\{separateLabel \? undefined : label\}/);
 assert.match(text,/accessibilityLabel=\{accessibilityLabel \?\? \(typeof label === 'string' \? label : undefined\)\}/);
 assert.doesNotMatch(text,/overflow: 'hidden'|allowFontScaling=\{false\}/);
});
