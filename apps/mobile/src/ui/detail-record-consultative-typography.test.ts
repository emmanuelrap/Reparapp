import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./WorkshopApp.tsx',import.meta.url),'utf8');
const nodes=[
  {
    "id": "D1",
    "line": 390,
    "before": "<Text>{detail.customer.name}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D2",
    "line": 390,
    "before": "<Text>Teléfono: {detail.customer.phone ?? 'Sin registrar'}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D3",
    "line": 391,
    "before": "<Text>Domicilio: {detail.customer.address ?? 'Sin registrar'}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D4",
    "line": 392,
    "before": "<Text>Nota interna: {detail.customer.internal_note}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D5",
    "line": 393,
    "before": "<Text>{detail.vehicle.description}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D6",
    "line": 393,
    "before": "<Text>Placa: {detail.vehicle.plate ?? 'Sin registrar'}</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "D7",
    "line": 393,
    "before": "<Text>Serie / identificador: {detail.vehicle.serial_number??'Sin registrar'}</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "D8",
    "line": 394,
    "before": "<Text>Marca / modelo: {[detail.vehicle.brand, detail.vehicle.model].filter(Boolean).join(' / ') || 'Sin registrar'}</Text>",
    "variant": "bodySmall"
  },
  {
    "id": "D9",
    "line": 395,
    "before": "<Text>Nota interna: {detail.vehicle.internal_note}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D10",
    "line": 396,
    "before": "<Text>{detail.job.intake_reason}</Text>",
    "variant": "bodyLarge"
  },
  {
    "id": "D11",
    "line": 397,
    "before": "<Text>Nota interna: {detail.job.internal_note ?? 'Sin registrar'}</Text>",
    "variant": "bodyLarge"
  }
] as const;
for(const variant of ['bodyLarge','bodySmall'] as const)test('DetailRecord consultative '+variant+' keeps exact child expressions',()=>{for(const n of nodes.filter(n=>n.variant===variant)){const expected=n.before.replace('<Text>','<Text variant="'+n.variant+'">');assert.equal(source.split(expected).length-1,1,n.id+':'+n.line);assert.ok(!source.includes(n.before));}});
test('existing consultative ramp remains primary16/24 and secondary14/20',()=>{assert.equal(typography.bodyLarge.fontSize,16);assert.equal(typography.bodyLarge.lineHeight,24);assert.equal(typography.bodySmall.fontSize,14);assert.equal(typography.bodySmall.lineHeight,20);});
