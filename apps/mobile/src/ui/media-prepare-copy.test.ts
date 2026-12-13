import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('unexpected picker and preparation failures are not described as remote uploads',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/No se pudo seleccionar o preparar el archivo\. Intenta de nuevo/);
 assert.match(s,/No se pudo preparar el archivo\. Intenta de nuevo/);
 assert.match(s,/e instanceof MediaError\?mediaMessage\(e\)/);
});
