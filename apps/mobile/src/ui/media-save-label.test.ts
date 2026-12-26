import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('selected media label does not promise local persistence',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/Carga pendiente de confirmar':'Borrador seleccionado/);
 assert.doesNotMatch(s,/Borrador guardado en este dispositivo/);
 assert.match(s,/editorDrafts\.write\(scope,next\)/);
});
