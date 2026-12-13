# Datos dummy de recepción

**Archivo:** [receiving-demo.json](receiving-demo.json).  
**Uso:** revisar estructura/relaciones y alimentar el adaptador demo de [la app Expo](../apps/mobile/README.md). No es un seed SQL, importador de Supabase ni una sesión real.

El [contrato del primer corte](../docs/first-slice-contract.md) conserva la estructura; este fixture contiene ejemplos, no otra definición de columnas. El [plan](../docs/implementation-plan.md) delimita la fase actual.

## Contenido

- Dos negocios ficticios, A y B.
- Cinco identidades simuladas: propietario A, operador A, operador B, sin membresía e inactiva A.
- Clientes homónimos y sin teléfono; vehículos con descripción y sin foto.
- Tres trabajos recibidos en Nuevo, sin servicios, precios, pagos o garantías inventadas.
- Relaciones cliente/trabajo/vehículo e historial inicial.
- Recibos de operaciones vacíos: estos trabajos son un snapshot demo precargado, no resultados de ejecutar RPC. El futuro mock crea recibos al simular intenciones nuevas.

## Cómo leerlo

`meta` describe el contexto; `mock_actors` contiene identidades **simuladas**; `tables` agrupa ejemplos de las ocho tablas del corte. UUID y fechas son estables y ficticios. La zona horaria es un valor de ejemplo, no configura el negocio real.

`mock_actors` no pertenece al esquema de negocio ni representa filas de `auth.users`. No tiene contraseñas, tokens o cuentas reales. El bloque completo no se importa en Supabase. Cuando se implemente acceso real, las identidades se prepararán por el mecanismo autorizado correspondiente.

## Qué permite revisar

1. Listado/detalle: reconocer cliente/vehículo, motivo y estado textual.
2. Cliente sin teléfono y trabajo sin servicio/anticipo.
3. Homónimos: mismo nombre no significa mismo ID.
4. Aislamiento simulado: un mock puede seleccionar A o B según identidad, pero esto no acredita RLS real.
5. Recepción nueva: partir de estas fichas o de datos nuevos según el contrato, sin duplicar por nombre.

Errores de red, concurrencia, idempotencia y permisos necesitan lógica/tests además del JSON; un fixture por sí solo no los ejecuta. No hay fotos, llamadas de IA o WhatsApp ni servicios externos asociados.
