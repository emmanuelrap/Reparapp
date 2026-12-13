import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=readFileSync(new URL('./DiagnosisPanel.tsx',import.meta.url),'utf8');

test('diagnosis length rejection identifies the field before changing the local capture',()=>{
 const change=source.slice(source.indexOf('const change='),source.indexOf('const discard='));
 assert.match(change,/setLengthError\(values\.diagnosis/);
 assert.match(change,/setValidationAttempt\(value=>value\+1\)/);
 assert.ok(change.indexOf('setLengthError(')<change.indexOf('current.current=d'));
 assert.doesNotMatch(change,/setError\('El diagnóstico admite/);
 assert.match(source,/message=\{lengthError==='diagnosis'\?/);
 assert.match(source,/lengthError==='reason'\?/);
 assert.equal((source.match(/validationAttempt=\{validationAttempt\}/g)||[]).length,2);
});

test('correction and discard clear obsolete diagnosis length feedback',()=>{
 const change=source.slice(source.indexOf('current.current=d'),source.indexOf('const discard='));
 assert.match(change,/setLengthError\(''\)/);
 const discard=source.slice(source.indexOf('const discard='),source.indexOf('const save='));
 assert.match(discard,/await editorDrafts.discardIfUnchanged\(scope,expected\)/);
 assert.match(discard,/setLengthError\(''\)/);
});
