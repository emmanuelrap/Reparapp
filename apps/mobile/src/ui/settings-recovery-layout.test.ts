import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=()=>readFileSync(new URL('./BusinessSettingsScreen.tsx',import.meta.url),'utf8');

test('settings distinguishes recovered capture without changing read or save contracts',()=>{
 const text=source();
 assert.match(text,/setRecovered\(!!d\);setDraft\(d\?\?/);
 assert.match(text,/recovered\?'Borrador recuperado de este dispositivo/);
 assert.match(text,/await service.write\(scope,request\);let cleared=false;try\{cleared=await editorDrafts.clear\(scope,request.operation_key\);\}catch/);
 assert.match(text,/editing&&owner\?<SettingsEditor/);
});

test('settings route and editor share stable, distinct focus headings',()=>{
 const text=source();
 assert.match(text,/headingId=useRouteHeading\(\),editorHeadingId=useId\(\)/);
 assert.match(text,/<SectionHeading headingId=\{headingId\} title="Ajustes del negocio"/);
 assert.match(text,/document\.getElementById\(editing\?editorHeadingId:headingId\)\?\.focus\(\)/);
});

test('settings discard requires an explicit decision and cannot erase a pending operation',()=>{
 const text=source();
 assert.match(text,/onPress=\{\(\)=>setDiscardOpen\(true\)\}>Descartar borrador/);
 assert.match(text,/if\(copyActive\|\|!ready\|\|lock.current\|\|!draft\|\|draft.pending\)return/);
 assert.match(text,/Dialog visible=\{discardOpen\} focusReturnId=\{focusReturnId\} dismissable=\{!busy\}/);
 assert.match(text,/onPress=\{\(\)=>setDiscardOpen\(false\)\}>Conservar edición/);
 assert.match(text,/onPress=\{\(\)=>void discard\(\)\}>Descartar edición/);
 assert.match(text,/await editorDrafts.discardIfUnchanged\(scope,draft\);if\(!removed\)/);
});

test('login shares associated feedback and keeps first missing field as focus target',()=>{
 const text=readFileSync(new URL('./LoginScreen.tsx',import.meta.url),'utf8');
 assert.match(text,/<FieldInput inputRef=\{identifierRef\}/);
 assert.match(text,/<FieldInput inputRef=\{passwordRef\}/);
 assert.match(text,/message=\{submitted && !!identifier.trim\(\) && !password/);
 assert.match(text,/setIdentifier\(value\); setSubmitted\(false\)/);
 assert.match(text,/setPassword\(value\); setSubmitted\(false\)/);
 assert.match(text,/if \(!identifier.trim\(\)\) \{ identifierRef.current\?\.focus\(\); return; \}/);
 assert.match(text,/if \(!password\) \{ passwordRef.current\?\.focus\(\); return; \}/);
 assert.match(text,/await signIn\(\{ identifier, password \}\)/);
});
