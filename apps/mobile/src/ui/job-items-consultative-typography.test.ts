import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./JobItemsPanel.tsx',import.meta.url),'utf8');
const nodes=[
  {
    "id": "I1",
    "line": 42,
    "before": "<Text>{item.description}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "I2",
    "line": 46,
    "before": "<Text>Tienda: {item.store_name ?? 'Pendiente'} · Compra: {item.purchased_on ?? 'Pendiente'}</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "I3",
    "line": 51,
    "before": "<Text>Nota: {item.note}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "I4",
    "line": 126,
    "before": "<Text>Sin servicios solicitados.</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "I5",
    "line": 126,
    "before": "<Text>Solicitud registrada; no acredita que el servicio esté realizado.</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "I6",
    "line": 129,
    "before": "<Text>Sin servicios registrados.</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "I7",
    "line": 132,
    "before": "<Text>Sin insumos registrados.</Text>",
    "variant": "bodySmall"
  }
] as const;
for(const variant of ['bodyLarge','bodySmall'] as const)test('JobItems consultative '+variant+' keeps exact child expressions',()=>{for(const n of nodes.filter(n=>n.variant===variant)){const expected=n.before.replace('<Text>','<Text variant="'+n.variant+'">');assert.equal(source.split(expected).length-1,1,n.id+':'+n.line);assert.ok(!source.includes(n.before));}});
test('existing consultative ramp remains primary16/24 and secondary14/20',()=>{assert.equal(typography.bodyLarge.fontSize,16);assert.equal(typography.bodyLarge.lineHeight,24);assert.equal(typography.bodySmall.fontSize,14);assert.equal(typography.bodySmall.lineHeight,20);});
