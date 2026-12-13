import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('cancelled draft has a single contextual prohibition while pending retry retains summary notice',()=>{
 const s=readFileSync(new URL('./PaymentsPanel.tsx',import.meta.url),'utf8');assert.match(s,/data\.status==='cancelled'\?\(!draft\?\.pending&&draft\?\.action==='record'&&!resource\.loading&&!resource\.error\?'':'No se registran/);assert.match(s,/!draft\.pending&&draft\.action==='record'&&data\?\.status==='cancelled'&&!resource\.loading&&!resource\.error\?<Text variant="bodySmall">No se registran/);
});
