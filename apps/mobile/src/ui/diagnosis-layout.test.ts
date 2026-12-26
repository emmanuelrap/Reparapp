import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const text = readFileSync(new URL('./DiagnosisPanel.tsx', import.meta.url), 'utf8');

test('diagnosis fields share feedback and retain existing character and correction rules', () => {
  assert.match(text, /<FieldInput label="Diagnóstico \(opcional\)" multiline maxLength=\{8000\} editable=\{!locked\}/);
  assert.match(text, /<FieldInput label="Motivo de la corrección" multiline maxLength=\{2000\} editable=\{!locked\} message=\{reasonError\?'Indica el motivo de la corrección.'/);
  assert.match(text, /Array.from\(values.diagnosis\).length>4000/);
  assert.match(text, /Array.from\(values.reason\).length>1000/);
  assert.match(text, /frozen.original!==null&&frozen.original!==\(frozen.diagnosis.trim\(\)\|\|null\)&&!frozen.reason.trim\(\)/);
  assert.doesNotMatch(text, /<TextInput|<HelperText/);
});

test('discard requires a decision and serializes only local cleanup', () => {
  assert.match(text, /onPress=\{\(\)=>\{if\(!copyActive\)setDiscardOpen\(true\);\}\}>Descartar borrador/);
  assert.match(text, /<Dialog visible=\{discardOpen\} dismissable=\{!busy\}/);
  assert.match(text, />Conservar borrador<\/ActionButton>/);
  const start = text.indexOf('const discard=async'), end = text.indexOf('const save=async');
  const discard = text.slice(start, end);
  assert.match(discard, /if\(copyActive\|\|saving.current\|\|!current.current\|\|current.current.pending\)return/);
  assert.match(discard, /saving.current=true;setBusy\(true\)/);
  assert.match(discard, /await editorDrafts.discardIfUnchanged\(scope,expected\)/);
  assert.match(discard, /finally\{saving.current=false;if\(alive.current\)setBusy\(false\)/);
  assert.doesNotMatch(discard, /reader\.|onSaved\(/);
});

test('diagnosis loading is not shown while retry needs user action',()=>{const s=readFileSync(new URL('./DiagnosisPanel.tsx',import.meta.url),'utf8');assert.match(s,/<AttentionReadState headingId=\{headingId\} loading=\{!ready&&!error\} error=\{!ready\?error:''\}/);});

test('diagnosis holds a recovered draft while its conflict copy is unresolved',()=>{
  assert.match(text,/const copyActive=conflictCopy\?\.scope===copyScope/);
  assert.match(text,/locked=busy\|\|!!draft\?\.pending\|\|closed\|\|copyActive/);
  assert.match(text,/if\(copyActive\|\|saving.current\|\|!ready\|\|!current.current\)return/);
  assert.match(text,/disabled=\{copyActive\|\|closed&&!draft.pending\}/);
  assert.match(text,/Para continuar editando, descarta la copia cuando ya no la necesites/);
});
