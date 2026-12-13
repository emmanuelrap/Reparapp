import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('private export discards stale response before invoking save',()=>{
 const s=readFileSync(new URL('./BusinessReportPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/generation\.current\+\+.*actorId,businessId,owner,service/);
 assert.match(s,/await service\.export\(\{actorId,businessId\}\);if\(requestGeneration!==generation\.current\)return;const outcome=await createExportRuntime\(\)\.save\(data\)/);
 assert.match(s,/await createExportRuntime\(\)\.save\(data\);if\(requestGeneration!==generation\.current\)return/);
});
