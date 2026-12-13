import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');
test('consulted estimate absence preserves its entire conditional and two sentences with secondary role',()=>{
  assert.equal(source.split('{!entries.length?<Text variant="bodySmall">Aún no hay presupuestos. No se deduce la aceptación de un pago o del estado del trabajo.</Text>:null}').length-1,1);
});
test('existing secondary reading ramp remains 14/20',()=>{
  assert.equal(typography.bodySmall.fontSize,14);
  assert.equal(typography.bodySmall.lineHeight,20);
});
