import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');
test('compact add-services action keeps its full label without the decorative icon',()=>{
  assert.equal(source.split('<ActionButton disabled={blocked} onPress={()=>setAdding(!adding)}>{adding?\'Ocultar borrador de servicios\':\'Agregar servicios por realizar\'}</ActionButton>').length-1,1);
});
test('add-services action preserves disabled, toggling handler and both label branches',()=>{
  assert.equal((source.match(/<ActionButton disabled=\{blocked\}(?: icon="plus")? onPress=\{\(\)=>setAdding\(!adding\)\}>\{adding\?'Ocultar borrador de servicios':'Agregar servicios por realizar'\}<\/ActionButton>/g)??[]).length,1);
});
