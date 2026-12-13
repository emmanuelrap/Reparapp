import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('claim concept rejection associates feedback and repeats its correction focus without writes',()=>{
 const s=readFileSync(new URL('./WarrantyClaimsPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/setItemValidationAttempt\(value=>value\+1\)/);
 assert.match(s,/ref=\{itemHost\} role="radiogroup"/);
 assert.match(s,/'aria-describedby':field==='item_id'\?itemFeedbackId:undefined/);
 assert.match(s,/'aria-invalid':field==='item_id'/);
 assert.match(s,/nativeID=\{itemFeedbackId\}/);
 assert.match(s,/querySelector<HTMLElement>\('\[role="radio"\]:not\(\[aria-disabled="true"\]\)'\)/);
 assert.match(s,/\[field,itemValidationAttempt,registrationOpen,visible,blocked\]/);
 const start=s.indexOf('if(!itemId)'),rejection=s.slice(start,s.indexOf('if(!problem.trim())',start));
 assert.match(rejection,/return;/);
 assert.doesNotMatch(rejection,/save\(|journal\.|service\./);
});
