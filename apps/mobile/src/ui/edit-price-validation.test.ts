import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

for(const file of ['ServiceEditor.tsx','MaterialEditor.tsx'])test(`${file} signals each rejected edit to its existing shared input`,()=>{
 const source=readFileSync(new URL(`./${file}`,import.meta.url),'utf8');
 assert.match(source,/\[validationAttempt,setValidationAttempt\]=useState\(0\)/);
 const save=source.slice(source.indexOf('const save='),source.indexOf('const field=('));
 assert.match(save,/setValidationAttempt\(value=>value\+1\)/);
 assert.match(source,/<ItemInput[^]*?validationAttempt=\{validationAttempt\}/);
 assert.ok(save.indexOf('Request(')<save.indexOf('await writer.'));
});
