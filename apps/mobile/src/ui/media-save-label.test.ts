import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('selected media label does not promise local persistence',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/Carga pendiente de confirmar':'Captura seleccionada/);
 assert.doesNotMatch(s,/Captura guardada en este dispositivo/);
 assert.match(s,/editorDrafts\.write\(scope,next\)/);
});
