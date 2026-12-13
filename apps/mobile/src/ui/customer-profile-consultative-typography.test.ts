import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./CustomersScreen.tsx',import.meta.url),'utf8');
const nodes=[
  {
    "id": "C1",
    "line": 52,
    "before": "<Text>Teléfono: {data.customer.phone??'Sin registrar'}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "C2",
    "line": 52,
    "before": "<Text>Domicilio: {data.customer.address??'Sin registrar'}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "C3",
    "line": 53,
    "before": "<Text>{data.customer.internal_note}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "C4",
    "line": 58,
    "before": "<Text>Se muestran las primeras 50 fichas. Consulta al administrador para revisar el resto.</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "C5",
    "line": 59,
    "before": "<Text>Este cliente no tiene equipos o vehículos activos registrados.</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "C6",
    "line": 60,
    "before": "<Text>{[assetLabel(v),v.brand,v.model,v.plate,v.serial_number].filter(Boolean).join(' · ')||'Sin datos adicionales'}</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "C7",
    "line": 61,
    "before": "<Text>{v.internal_note}</Text>",
    "variant": "bodyLarge"
  }
] as const;
for(const variant of ['bodyLarge','bodySmall'] as const)test('CustomerProfile consultative '+variant+' keeps exact child expressions',()=>{for(const n of nodes.filter(n=>n.variant===variant)){const expected=n.before.replace('<Text>','<Text variant="'+n.variant+'">');assert.equal(source.split(expected).length-1,1,n.id+':'+n.line);assert.ok(!source.includes(n.before));}});
test('existing consultative ramp remains primary16/24 and secondary14/20',()=>{assert.equal(typography.bodyLarge.fontSize,16);assert.equal(typography.bodyLarge.lineHeight,24);assert.equal(typography.bodySmall.fontSize,14);assert.equal(typography.bodySmall.lineHeight,20);});
