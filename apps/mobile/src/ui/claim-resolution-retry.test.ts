import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('both empty resolution decisions advance the field focus signal before confirmation',()=>{
 const source=readFileSync(new URL('./WarrantyClaimsPanel.tsx',import.meta.url),'utf8');
 const field=source.slice(source.indexOf('<FieldInput inputRef={resolutionInput}'));
 assert.match(field.slice(0,field.indexOf('/>')),/validationAttempt=\{resolutionValidationAttempt\}/);
 for(const decision of ['resolved','rejected']){
  const end=source.indexOf(`setDecision('${decision}');`);
  assert.ok(end>=0,'existing decision handler must remain present');
  const start=source.lastIndexOf('if(!resolution.trim())',end);
  const guard=source.slice(start,end);
  assert.match(guard,/setField\('resolution'\)/);
  assert.match(guard,/setResolutionValidationAttempt\(value=>value\+1\)/);
  assert.match(guard,/return;/);
  assert.doesNotMatch(guard,/\bsave\(|\btransition\(|journal\./);
 }
});
