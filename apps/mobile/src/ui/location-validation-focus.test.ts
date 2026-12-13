import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';

test('local creation repeats field feedback through the shared validation attempt',()=>{
 const source=readFileSync(new URL('./BusinessLocationsScreen.tsx',import.meta.url),'utf8');
 assert.match(source,/const \[validationAttempt,setValidationAttempt\]=useState\(0\)/);
 assert.match(source,/VALIDATION_ERROR'&&!r\)\{setField\(e.field\?\?'name'\);setValidationAttempt\(v=>v\+1\);setCreateOpen\(true\)/);
 assert.match(source,/<FieldInput label="Nombre del local \*"[^\n]*validationAttempt=\{validationAttempt\}/);
 const save=source.slice(source.indexOf('const save=async'),source.indexOf('const clear='));
 assert.ok(save.indexOf('normalizeLocationRequest')<save.indexOf('journal.write'));
 assert.ok(save.indexOf('journal.write')<save.indexOf('service.write'));
});
