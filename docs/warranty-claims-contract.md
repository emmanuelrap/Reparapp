# Reclamaciones de garantía

**Recorrido:** Trabajo → Reclamaciones de garantía → Consultar reclamaciones. Seleccionar un servicio o insumo y describir la falla. Se conserva el trabajo original, sin reabrirlo ni modificar sus pagos.

```mermaid
flowchart LR
  A[Concepto original y falla] --> B[Recibida]
  B --> C[En revisión]
  B --> D{Resolución del propietario}
  C --> D
  D --> E[Resuelta]
  D --> F[No cubierta con motivo]
```

## Operación

| Acción | Propietario | Operador |
| --- | --- | --- |
| Consultar antecedentes y condiciones | Sí | Sí |
| Registrar falla y pasar a revisión | Sí | Sí |
| Cerrar con evaluación y resolución | Sí | No |

- Cada reclamación corresponde a un concepto del mismo trabajo y negocio. Falla obligatoria, hasta 2000 caracteres.
- El rechazo local de una falla vacía o con solo espacios se muestra junto al campo; cada intento vuelve a enfocarlo mediante el componente compartido. Corregir limpia el error. Este rechazo no guarda una intención ni registra la reclamación.
- Si falta el concepto, el grupo de selección se marca inválido y se vincula al error. En web, cada rechazo enfoca la primera opción habilitada; sin opciones, el grupo sirve de destino de corrección. Elegir un concepto limpia ese error sin enviar la reclamación. En iOS se anuncia el mensaje; la interacción nativa requiere verificación propia.
- Guarda una copia del nombre, tipo, versión del concepto, duración, cobertura, exclusiones, tienda e inicio conocidos al recibirla. Corregir después el concepto no reescribe ese antecedente.
- Mano de obra: inicio en entrega efectiva y únicamente para un servicio realizado. Pieza: inicio en compra, aunque el trabajo no esté entregado. Datos pendientes siguen pendientes.
- **En revisión** no lleva resolución de cierre. **Resuelta** y **No cubierta** requieren evaluación/solución o motivo, hasta 2000 caracteres, y confirmación. No se reabren desde este recorrido.
- La fecha calculada no aprueba ni rechaza cobertura. El propietario registra la decisión del negocio; una pieza no recibe aprobación de tienda por cambiar este estado.
- Se permiten hasta 100 reclamaciones por trabajo. No se eliminan antecedentes.

## Guardado y recuperación

Antes de enviar, guardar una intención exacta por persona/negocio/trabajo. Tras perder conexión o respuesta, conservarla y ofrecer **Reintentar guardado**. El servidor devuelve el resultado original de esa intención sin repetir la reclamación o el evento.

Un conflicto de versión exige consultar el estado actual, no sobrescribir la revisión de otra persona. Cambiar identidad no expone la intención anterior. Un almacenamiento ilegible se informa y ofrece recuperación; no se sustituye silenciosamente por vacío.

Una intención presente pero vacía se considera ilegible, tanto para reclamaciones como para intervenciones y reemplazos. Las solicitudes locales en cola conservan los datos con los que se iniciaron; estas protecciones no garantizan exclusión entre procesos independientes.

Al ocultar y volver a consultar reclamaciones, trabajos relacionados o reemplazos, se releen sus datos. Los paneles permanecen montados para conservar los campos y las intenciones pendientes; reabrir no envía ni borra la captura. No implica actualización en tiempo real mientras la sección sigue abierta.

En web, reintentar una consulta de reclamaciones devuelve el foco al error si vuelve a fallar o al encabezado de la sección si termina correctamente, cuando desaparece el botón que inició el intento. No toma el foco en la consulta inicial ni lo roba de otro control; ocultar, desmontar o cambiar el alcance cancela esa devolución pendiente. La captura se conserva y la consulta no envía la intención guardada.

Recuperar la lectura de una intención guardada aplica el mismo criterio de foco en web, sin activar el envío. Ocultar la sección invalida el resultado de una recuperación pendiente; al volver se relee el almacenamiento del alcance actual. Esto cancela la aplicación de la respuesta, no la operación física de lectura. Los textos y selección de la captura se conservan dentro de su contexto.

El estado local de reclamaciones pertenece a la combinación de persona, negocio y trabajo. Al cambiar uno de esos ejes, el componente reinicia su estado e hidrata únicamente la intención del nuevo contexto; no hereda selección, texto, errores ni una intención pendiente del anterior. No borra el almacenamiento del contexto anterior ni promete recuperar capturas que nunca se persistieron.

## Contrato técnico

[SQL27](../sql/27_reclamaciones_garantia.sql), incremental después de SQL11, agrega tablas privadas `warranty_claims`, `warranty_claim_events` y `warranty_claim_receipts` con RLS. Cliente sin SELECT/escritura directa; RPC con rol interno limitado sin login ni bypass RLS.

- `read_warranty_claims({business_id,job_id})`: `{entries}` con reclamaciones del trabajo autorizado.
- `write_warranty_claim`: `business_id`, `job_id`, `operation_key`, `action`, `claim_id`, `item_id`, `expected_version`, `problem`, `status`, `resolution`; todos los campos presentes, NULL cuando no aplican.
- Crear: `action=create`, `item_id` obligatorio, estado `received`, falla; ID/versión/resolución NULL.
- Transición: `action=transition`, ID/versión de reclamación; concepto/falla NULL; `reviewing`, `resolved` o `rejected`.
- Perfil y membresía vigentes antes de leer un recibo; propietario para resolución. Clave por actor/negocio, hash exacto, bloqueo de operación/trabajo, versión optimista de reclamación y auditoría atómica.
- Respuesta `{ok,replayed,data}`: la app confirma alcance, actor, concepto, estado y versión antes de limpiar la intención.
- Los adaptadores de reclamaciones, intervenciones y reemplazos normalizan excepciones de transporte como error remoto de dominio; no propagan el detalle crudo ni dan por cancelado un guardado cuya respuesta se perdió. Una lectura abortada no confirma resultados.

## Intervención relacionada

**Recorrido:** Detalle → Trabajos relacionados por garantía → Consultar trabajos relacionados → Crear intervención junto a una reclamación abierta → Confirmar. Propietario y operador con acceso activo pueden crearla.

- Una reclamación recibida o en revisión admite **un trabajo relacionado**. Una reclamación cerrada no crea una intervención nueva; el enlace ya existente se conserva.
- El nuevo trabajo inicia como recibido, con el mismo cliente y equipo, y la falla reportada como motivo. No copia servicios, insumos, pagos, fechas ni condiciones de garantía del original.
- No cambia estado, versión, cobros ni resolución del trabajo/reclamación originales. Crear intervención no significa aprobar cobertura, autorizar reparación gratuita o aceptar garantía de tienda.
- El enlace puede consultarse desde el trabajo original y desde la intervención. Cancelar la intervención conserva el antecedente; no habilita crear otra para la misma reclamación.
- Servicios ejecutados e insumos sustituidos se registran en el nuevo trabajo. La relación directa se registra explícitamente desde la intervención; nunca se infiere por compartir nombre.
- Intención persistida por actor/negocio/trabajo antes de enviar; respuesta perdida se reintenta sin duplicar. Una creación concurrente devuelve el enlace al actualizar; una versión obsoleta obliga a releer.

[SQL28](../sql/28_intervencion_garantia.sql), incremental único después de SQL27, agrega `private.claim_interventions` y `private.claim_intervention_receipts`, con RLS y acceso exclusivamente mediante RPC:

| RPC | Solicitud | Resultado |
| --- | --- | --- |
| `read_claim_interventions` | `business_id`, `job_id` | `{entries}`: enlaces de origen o destino autorizados. |
| `create_claim_intervention` | `business_id`, `job_id` original, `claim_id`, `expected_version` de reclamación, `operation_key` | `{ok,replayed,data}`: enlace y actor confirmados. |

Reutiliza el rol interno limitado de reclamaciones; delega únicamente `receive_job` para crear la recepción dentro de la misma transacción. No agrega permisos Auth ni escrituras directas al cliente. Bloqueo compartido con transiciones, unicidad por reclamación, autorización antes de replay y rollback de recepción/enlace/recibos. Funciones con esquema explícito y `search_path` vacío conforme a [PostgreSQL](https://www.postgresql.org/docs/current/sql-createfunction.html).

No devuelve dinero, registra aceptación de proveedor ni envía mensajes. Son procesos separados; estado de reclamación no equivale a estado del trabajo.

**Verificación:** [plan y cobertura](implementation-plan.md), `node sql/tests/check_warranty_claims_runtime.mjs` y pruebas de `warranty-claims.test.ts`. La restauración PGlite de pruebas no es un respaldo de Supabase ni incluye archivos remotos.

## Relación de pieza original y reemplazo

En **Detalle → Piezas reemplazadas por garantía → Consultar reemplazos**, una intervención de reclamación de pieza permite elegir uno de sus insumos registrados y confirmar la relación permanente. Una reclamación tiene un reemplazo; una pieza nueva no se usa en dos relaciones. Servicios no son piezas.

SQL29 agrega `read_material_replacements({business_id,job_id})` y `link_material_replacement({business_id,job_id,claim_id,item_id,operation_key})`. El servidor verifica que sea la intervención de esa reclamación y que el insumo pertenezca al nuevo trabajo. Guarda copia de condiciones originales de la reclamación y condiciones actuales de la pieza nueva. Cambios posteriores al concepto no reescriben esa copia. Compra/tienda/garantía de la pieza nueva deben capturarse en su insumo; la relación no reinicia la garantía anterior, modifica cargos o aprueba cobertura.

Consulta desde ambos trabajos, intención persistida antes de enviar, recibo exacto y autorización antes de replay. La selección toma el concepto comprometido al momento de guardar; no otorga permisos de escritura o bloqueo de fila al rol de reclamaciones. Puede documentarse después del cierre del trabajo/reclamación sin reabrirlos.
