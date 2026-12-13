import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('repeated followup field rejection signals the reason before a remote write',()=>{
 const source=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 const save=source.slice(source.indexOf('const save='),source.indexOf('const state='));
 assert.match(save,/if\(f\)setValidationAttempt\(value=>value\+1\)/);
 const request=source.slice(source.indexOf('const requestFor='),source.indexOf('const confirm='));
 assert.match(request,/normalizeFollowup\(/);
 assert.match(request,/validateFollowup\(/);
 assert.ok(save.indexOf('requestFor(d)')>=0);
 assert.ok(save.indexOf('requestFor(d)')<save.indexOf('await editorDrafts.write('));
 assert.ok(save.indexOf('requestFor(d)')<save.indexOf('await writer.update('));
 const reason=source.slice(source.indexOf('<FieldInput label="Motivo *"'),source.indexOf('onChangeText={reason=>update({reason})}'));
 assert.match(reason,/validationAttempt=\{validationAttempt\}/);
});

test('invalid followup capture is validated before opening a state confirmation',()=>{
 const source=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 const confirm=source.slice(source.indexOf('const confirm='),source.indexOf('const save='));
 assert.ok(confirm.indexOf('requestFor(current.current)')>=0);
 assert.ok(confirm.indexOf('requestFor(current.current)')<confirm.indexOf("setDialog('confirm')"));
 assert.doesNotMatch(confirm,/writer\.|drafts\.|void save/);
 assert.match(confirm,/if\(f\)setValidationAttempt\(value=>value\+1\)/);
 assert.match(source,/!selectedAction\?\.confirm\?void save\(\):confirm\(\)/);
});
