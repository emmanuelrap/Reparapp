import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');

// Composition guards supplement browser focus/retry checks; not remote writes.
test('catalogs signal each invalid submission without tying focus to edits or resize',()=>{
 for(const file of ['ServiceCatalogScreen.tsx','SupplyCatalogScreen.tsx']){
  const text=source(`./${file}`);
  assert.match(text,/const \[validationAttempt,setValidationAttempt\]=useState\(0\)/);
  assert.match(text,/if\(field\)\{setFieldError\(field\);setValidationAttempt\(n=>n\+1\)/);
  assert.match(text,/validationAttempt=\{validationAttempt\} error=\{fieldError===k\?fieldMessages\[k\]:undefined\}/);
  assert.equal((text.match(/setValidationAttempt\(n=>n\+1\)/g)??[]).length,1);
  assert.match(text,/setWarrantyOpen\(true\)/);
 }
});

test('shared field retry focuses only actionable errors and keeps accessible feedback',()=>{
 assert.match(source('./ItemInput.tsx'),/validationAttempt=\{validationAttempt\}/);
 const text=source('./forms.tsx');
 assert.match(text,/\[message, props.disabled, props.editable, validationAttempt\]/);
 assert.match(text,/if \(message && !props.disabled && props.editable !== false\)/);
 assert.match(text,/scrollIntoView\(\{ block: 'nearest', inline: 'nearest' \}\)/);
 assert.match(text,/\[message, validationAttempt\]/);
 assert.match(text,/accessibilityLiveRegion=\{message \? 'polite' : undefined\}/);
});
