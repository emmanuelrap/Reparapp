import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');

test('claim registration opens on field errors and keeps its controlled capture',()=>{
 const text=source('./WarrantyClaimsPanel.tsx');
 assert.match(text,/if\(field==='problem'\|\|field==='item_id'\)setRegistrationOpen\(true\)/);
 assert.match(text,/expanded=\{registrationOpen\}/);
 assert.match(text,/onPress=\{\(\)=>setRegistrationOpen\(v=>!v\)\}/);
 assert.match(text,/value=\{problem\}/);
 assert.match(text,/display:'none'/);
});
test('resolution context and final decision name the concept without changing transition payload',()=>{
 const text=source('./WarrantyClaimsPanel.tsx');
 assert.match(text,/Falla reportada: \{selected.problem\}/);
 assert.match(text,/inputRef=\{resolutionInput\}/);
 assert.match(text,/resolutionInput.current\?\.focus\(\)/);
 assert.match(text,/<Text variant="titleSmall">\{selected\?\.snapshot.name\}/);
 assert.match(text,/>Seguir evaluando<\/ActionButton>/);
 assert.match(text,/status,resolution:status==='reviewing'\?null:resolution.trim\(\)\|\|null/);
});
test('intervention and replacement decisions identify original and preserve cancellation',()=>{
 const interventions=source('./ClaimInterventionsPanel.tsx');
 assert.match(interventions,/selected\?\.snapshot.name/);
 assert.match(interventions,/>Volver sin crear<\/ActionButton>/);
 assert.match(interventions,/onPress=\{\(\)=>setSelected\(null\)\}/);
 const replacements=source('./MaterialReplacementsPanel.tsx');
 assert.match(replacements,/Pieza original:/);
 assert.match(replacements,/Pieza de reemplazo:/);
 assert.match(replacements,/>Conservar selección<\/ActionButton>/);
 assert.match(replacements,/onPress=\{\(\)=>setConfirm\(false\)\}/);
 assert.match(replacements,/>Vincular pieza<\/ActionButton>/);
});

test('retained warranty panels reread on reveal without unmounting captures',()=>{
 for(const file of ['WarrantyClaimsPanel.tsx','ClaimInterventionsPanel.tsx','MaterialReplacementsPanel.tsx']){
  const text=source(`./${file}`);
  assert.match(text,/visible=\{open\}/);
  assert.match(text,/useRefreshOnReveal\(visible,resource.retry\)/);
  assert.match(text,/display:'none'/);
 }
 const hook=source('./useRemoteResource.ts');
 assert.match(hook,/const previous = useRef\(visible\)/);
 assert.match(hook,/if \(visible && !previous.current\) retry\(\)/);
 assert.match(hook,/previous.current = visible/);
 assert.match(hook,/\[visible, retry\]/);
});
