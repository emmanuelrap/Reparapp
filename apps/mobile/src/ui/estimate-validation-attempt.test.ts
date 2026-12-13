import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('repeated estimate rejection reaches the shared date field before any write',()=>{
 const source=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 const date=source.slice(source.indexOf('<FieldInput label="Fecha estimada"'),source.indexOf('onChangeText={date=>update({date})}'));
 assert.match(date,/validationAttempt=\{validationAttempt\}/);
 const save=source.slice(source.indexOf('const save='),source.indexOf('const state='));
 assert.match(save,/if\(f\)setValidationAttempt\(value=>value\+1\)/);
 assert.ok(save.indexOf('requestFor(d)')>=0);
 assert.ok(save.indexOf('requestFor(d)')<save.indexOf('await editorDrafts.write('));
 assert.ok(save.indexOf('requestFor(d)')<save.indexOf('await writer.update('));
});
