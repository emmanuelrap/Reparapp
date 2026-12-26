import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
test('media cleanup failure keeps the completed result and explains possible local space use',()=>{
 const source=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 for(const outcome of ['Adjunto guardado','Borrador descartado'])assert.ok(source.includes(`${outcome}. No se pudo liberar su copia local; podría seguir ocupando espacio en este dispositivo.`));
});
