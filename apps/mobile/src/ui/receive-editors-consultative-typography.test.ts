import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const nodes={
  "ReceiveScreen": [
    {
      "line": 215,
      "variant": "bodySmall",
      "before": "<Text>Cliente, lo recibido y motivo. Los demás datos pueden esperar.</Text>"
    },
    {
      "line": 229,
      "variant": "bodyLarge",
      "before": "<Text>{selectedCustomer ? 'Seleccionado: ' + selectedCustomer.name + ' · Ficha ' + shortId(selectedCustomer.id) : draft.fields.customerId ? 'Ficha seleccionada: ' + shortId(draft.fields.customerId) + ' (no disponible en esta lista)' : 'Selecciona una ficha'}</Text>"
    },
    {
      "line": 232,
      "variant": "bodySmall",
      "before": "<Text>Primeras 50 coincidencias. Escribe más datos para precisar la búsqueda.</Text>"
    },
    {
      "line": 236,
      "variant": "bodySmall",
      "before": "<Text>{c.phone || 'Sin teléfono'}{c.internal_note ? ' · ' + c.internal_note : ''}</Text>"
    },
    {
      "line": 238,
      "variant": "bodySmall",
      "before": "<Text>Sin coincidencias. Cambia la búsqueda o selecciona Nuevo.</Text>"
    },
    {
      "line": 262,
      "variant": "bodyLarge",
      "before": "<Text>{selectedVehicle ? 'Seleccionado: ' + selectedVehicle.description : draft.fields.vehicleId ? 'Ficha seleccionada: ' + shortId(draft.fields.vehicleId) + ' (no disponible en esta lista)' : 'Selecciona una ficha de este cliente.'}</Text>"
    },
    {
      "line": 265,
      "variant": "bodySmall",
      "before": "<Text>Se muestran las primeras 50 fichas de este cliente.</Text>"
    },
    {
      "line": 269,
      "variant": "bodySmall",
      "before": "<Text>Este cliente aún no tiene equipos o vehículos guardados. Selecciona Nuevo.</Text>"
    }
  ],
  "ServiceEditor": [
    {
      "line": 55,
      "variant": "bodySmall",
      "before": "<Text>No hay servicios para editar. Agrega un servicio al trabajo primero.</Text>"
    },
    {
      "line": 58,
      "variant": "bodySmall",
      "before": "<Text>{draft.originalStatus==='requested'?'Servicio solicitado':'Servicio realizado'} · Versión {draft.expectedVersion}</Text>"
    },
    {
      "line": 61,
      "variant": "bodySmall",
      "before": "<Text>{selectedTemplateId ? `Catálogo: ${selectedTemplate?.name ?? 'Servicio vinculado'}` : 'Servicio personalizado'}</Text>"
    },
    {
      "line": 64,
      "variant": "bodySmall",
      "before": "<Text>No hay servicios en el catálogo. Puedes editar los datos de este servicio.</Text>"
    },
    {
      "line": 68,
      "variant": "bodySmall",
      "before": "<Text>Vacío: precio pendiente. 0: sin cargo.</Text>"
    },
    {
      "line": 71,
      "variant": "bodySmall",
      "before": "<Text>Inicia en entrega efectiva, no al marcar realizado.</Text>"
    }
  ],
  "MaterialEditor": [
    {
      "line": 89,
      "variant": "bodySmall",
      "before": "<Text>{closed?'No se registraron insumos en este trabajo.':'No hay insumos para editar. Agrega uno al trabajo primero.'}</Text>"
    },
    {
      "line": 92,
      "variant": "bodyLarge",
      "before": "<Text>Insumo: {currentItem?.name??draft.fields.name}</Text>"
    },
    {
      "line": 97,
      "variant": "bodySmall",
      "before": "<Text>Vacío: precio pendiente. 0: sin cargo.</Text>"
    },
    {
      "line": 105,
      "variant": "bodySmall",
      "before": "<Text>El costo de compra no se suma al cliente.</Text>"
    },
    {
      "line": 111,
      "variant": "bodySmall",
      "before": "<Text>Inicia en la fecha de compra, no en la entrega al cliente.</Text>"
    }
  ]
} as const;
for(const [name,targets] of Object.entries(nodes))test(name+' assigns explicit roles without changing child expressions',()=>{const source=readFileSync(new URL('./'+name+'.tsx',import.meta.url),'utf8');for(const target of targets){const expected=target.before.replace('<Text>','<Text variant="'+target.variant+'">');assert.equal(source.split(expected).length-1,1,name+':'+target.line);assert.ok(!source.includes(target.before), 'default variant removed');}});
test('existing semantic ramp remains 16/24 primary and 14/20 secondary',()=>{assert.equal(typography.bodyLarge.fontSize,16);assert.equal(typography.bodyLarge.lineHeight,24);assert.equal(typography.bodySmall.fontSize,14);assert.equal(typography.bodySmall.lineHeight,20);});
