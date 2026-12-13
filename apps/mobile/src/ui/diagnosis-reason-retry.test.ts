import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('each missing correction reason rejection advances the existing field focus signal',()=>{
 const source=readFileSync(new URL('./DiagnosisPanel.tsx',import.meta.url),'utf8');
 const start=source.indexOf("if(alive.current){if(e instanceof ItemError&&e.code==='REASON_REQUIRED')");
 assert.ok(start>=0,'confirmed reason rejection handler must remain present');
 const handler=source.slice(start,source.indexOf('else setError(',start));
 assert.match(handler,/setReasonError\(true\)/);
 assert.match(handler,/setValidationAttempt\(value=>value\+1\)/);
 assert.match(handler,/setError\(''\)/);
 const field=source.slice(source.indexOf('<FieldInput label="Motivo de la corrección"'));
 assert.match(field.slice(0,field.indexOf('/>')),/validationAttempt=\{validationAttempt\}/);
});
