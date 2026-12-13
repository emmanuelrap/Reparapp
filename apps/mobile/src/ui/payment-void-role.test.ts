import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('void draft requires owner but pending retry remains available',()=>{
 const s=readFileSync(new URL('./PaymentsPanel.tsx',import.meta.url),'utf8');assert.match(s,/current\.current\.action==='void'&&!owner/);assert.match(s,/!draft\.pending&&draft\.action==='void'&&!owner\?<Text/);assert.match(s,/Solo el propietario puede anular un pago/);assert.match(s,/disabled=\{copyActive\|\|!ready\|\|!draft\.pending&&\([^}]*draft\.action==='void'&&!owner\)\}/);
});
