import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('cancelled jobs prevent new draft payments but retain pending replay and void eligibility',()=>{
 const s=readFileSync(new URL('./PaymentsPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/current\.current\.action==='record'&&resource\.data\.status==='cancelled'/);
 assert.match(s,/if\(!current\.current\.pending&&\(!resource\.data\|\|resource\.loading\|\|resource\.error\|\|current\.current\.action==='record'&&resource\.data\.status==='cancelled'\|\|current\.current\.action==='void'&&!owner\)\)/);
 assert.match(s,/disabled=\{copyActive\|\|!ready\|\|!draft\.pending&&\(!data\|\|resource\.loading\|\|!!resource\.error\|\|draft\.action==='record'&&data\.status==='cancelled'\|\|draft\.action==='void'&&!owner\)\}/);
 assert.match(s,/No se registran nuevos pagos en un trabajo cancelado\. Puedes conservar o descartar este borrador/);
});
