import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('estimate response is bound to the selected estimate and work version',()=>{
 const s=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');assert.match(s,/decisionTarget\.current=\{estimateId:latest\.id,jobVersion\}/);assert.match(s,/decisionTarget\.current\?\.estimateId===latest\.id&&decisionTarget\.current\.jobVersion===jobVersion/);assert.match(s,/!!latest&&!latest\.response/);assert.match(s,/decision&&\(closed\|\|!owner\|\|!decisionCurrent\)/);assert.match(s,/setDecision\(null\);setNote\(''\);setChannel\('in_person'\)/);assert.match(s,/if\(latest&&decision&&decisionCurrent\)void save/);
});
