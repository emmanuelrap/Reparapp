import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const source=(name:string)=>readFileSync(new URL(`./${name}.tsx`,import.meta.url),'utf8');
test('owner setup sends each field rejection to shared repeated-validation feedback',()=>{
 const s=source('OwnerSetupScreen');
 assert.match(s,/setValidationAttempt\(v=>v\+1\)/);
 assert.equal((s.match(/<FieldInput[^\n]*validationAttempt=\{validationAttempt\}/g)??[]).length,4);
 for(const picker of ['RepairSectorPicker','TimezonePicker'])assert.match(s,new RegExp(`<${picker}[^\\n]*validationAttempt=\\{validationAttempt\\}`));
});
test('timezone correction clears its owner error and uses picker-local feedback',()=>{
 const s=source('OwnerSetupScreen'),picker=source('TimezonePicker');
 assert.match(s,/<TimezonePicker[^\n]*onChange=\{value=>\{setTimezone\(value\);setField\(''\);\}\}/);
 assert.match(s,/<TimezonePicker[^\n]*errorMessage=\{field==='timezone'/);
 assert.match(picker,/accessibilityRole="alert"/);
 assert.match(picker,/\[errorMessage,validationAttempt\]/);
 assert.match(picker,/setExpanded\(true\)/);
});
test('sector repeats opening and focus even when its error text is unchanged',()=>{
 assert.match(source('RepairSectorPicker'),/\[errorMessage,validationAttempt\]/);
});
