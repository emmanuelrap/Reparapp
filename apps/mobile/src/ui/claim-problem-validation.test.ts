import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('repeated empty claim problem signals its shared input before journal or writer',()=>{
 const source=readFileSync(new URL('./WarrantyClaimsPanel.tsx',import.meta.url),'utf8');
 const input=source.slice(source.indexOf('<FieldInput label="Falla reportada"'),source.indexOf('message={field===\'problem\''));
 assert.match(input,/validationAttempt=\{problemValidationAttempt\}/);
 const start=source.indexOf('if(!problem.trim())');
 const rejection=source.slice(start,source.indexOf('void save(',start));
 assert.match(rejection,/setProblemValidationAttempt\(value=>value\+1\)/);
 assert.match(rejection,/return;/);
 assert.doesNotMatch(rejection,/journal\.|service\.|save\(/);
});
