import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('repeated payment rejection signals shared fields without writing a payment',()=>{
 const source=readFileSync(new URL('./PaymentsPanel.tsx',import.meta.url),'utf8');
 const confirm=source.slice(source.indexOf('const confirm='),source.indexOf('const save='));
 assert.match(confirm,/if\(f\)setValidationAttempt\(value=>value\+1\)/);
 assert.doesNotMatch(confirm,/writer\.|drafts\.|void save/);
 assert.ok(confirm.indexOf('requestFor(')<confirm.indexOf("setDialog('save')"));
 assert.equal((source.match(/validationAttempt=\{validationAttempt\}/g)||[]).length,3);
});
