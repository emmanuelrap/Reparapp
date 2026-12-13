# Seguimiento del trabajo e Inicio operativo

Contrato técnico del recorrido **detalle → actualizar estado/fecha → consultar prioridades**. Reglas propietarias: [alcance §6](product-scope.md#6-estados-y-seguimiento); ubicación: [pantallas](mobile-navigation.md#inicio-operativo-y-cabecera-del-trabajo). Estado de implementación y evidencia: [plan](implementation-plan.md).

## Operaciones separadas

Una petición realiza una acción; no vuelve a enviar ni reemplaza servicios, insumos, pagos o datos de cliente.

| Acción | Datos específicos | Efecto |
|---|---|---|
| `set_estimate` | `planned_delivery_date`: fecha `AAAA-MM-DD` o NULL explícito | Cambiar/quitar estimación. No cambiar estado. |
| `change_status` | `status`, `reason` opcional, `delivered_on` solo para Entregado | Transición válida según alcance. No cambiar estimación. |

Comunes: `business_id`, `job_id`, `operation_key` UUID y `expected_job_version` entero positivo menor a2147483647. Campos desconocidos/actor enviado se rechazan. Motivo recortado, hasta2000 caracteres. Fechas reales de calendario desde año0001; no aceptar timestamps en lugar de fechas. `new` conserva su identificador técnico y se presenta como **Recibido**; no migrar estados existentes para cambiar la etiqueta.

## Concurrencia, acceso y recuperación

- RPC `update_job_followup(p_request jsonb)` del SQL11, una transacción y rol interno limitado. Cliente autenticado sin UPDATE directo, bajo RLS y pertenencia activa al negocio; identidad verificada por helper privado existente. No abrir grants sobre Auth.
- Normalizar petición, autenticar y reautorizar antes de consultar recibo por negocio/persona/clave; hash incluye acción, valores y versión esperada. Misma clave con otro payload: conflicto.
- Un recibo confirmado devuelve el resultado original incluso si el trabajo cambió después. Replay no reaplica entrega ni versiones. Reservar recibo y bloquear trabajo antes de evaluar versión/transición/fechas y escribir.
- Guardar `delivered_on` como fecha efectiva persistida del trabajo; no inferirla de una estimación ni de texto del historial. Trabajos existentes entregados sin fecha quedan pendientes de regularización, no reciben una fecha inventada. Corrección de entrega requiere un recorrido separado, no este RPC.
- Un cambio real incrementa versión y escribe un evento con acción, antes/después, motivo, autor y fecha; máximo600 eventos existentes, error explícito al exceder. Sin cambio, no duplicar evento/version. Una versión distinta requiere revisar datos actuales, no reintento automático con otra clave.
- Al entregar, `delivered_on` constituye el inicio de mano de obra para los servicios del trabajo; duraciones/condiciones snapshot se conservan, garantía de tienda sigue desde compra. No generar vencimientos ficticios ni resolver reclamaciones.
- Terminación no cambia ejecución individual de servicios, pagos ni comunicaciones. No marcar todas las líneas realizadas automáticamente. Mostrar pendientes antes de confirmar, sin inventar trabajo efectuado.
- Borrador separado por persona/taller/trabajo. Persistir intención exacta antes de RPC; resultado incierto bloquea modificación y permite reintentar. Error definitivo de validación/versión permite corrección conservando captura. Limpiar solo si coincide la clave confirmada y el resultado válido. Reemplazar o descartar requiere confirmación.
- Una captura local presente pero vacía es inválida, no ausencia: las operaciones la conservan sin sustituirla ni borrarla automáticamente. Las comparaciones de descarte y reemplazo congelan sus datos al invocarse.
- Lectura y escritura validan el mismo snapshot: trabajo de la base, alcance de la intención, acción y versión esperada. Una escritura inválida se rechaza antes de sustituir la captura anterior; la fecha parcial editable sigue permitida. La limpieza por recibo valida el snapshot completo antes de comparar su clave: datos dañados se conservan para recuperación, no se eliminan por coincidencia aislada. El descarte explícito sin clave es una acción distinta.

## Resultado y lecturas

Resultado esperado: `ok`, `replayed`, `data` con `job_id`, `job_version`, `changed`, `status`, `planned_delivery_date`, `delivered_on`. Validar tipos, ID y efecto correspondiente a la acción antes de limpiar borrador; no aceptar solo HTTP200.

El adaptador comprueba identidad antes y después de la operación. Si la sesión cambia mientras se guarda, no entrega una confirmación a la persona anterior ni limpia su intención; el efecto remoto puede existir y se reconcilia con la misma clave al recuperar acceso. No se asume rollback ni se reinician fecha/estado con una petición nueva.

Inicio necesita un resumen exacto del taller bajo RLS: contadores por estado y pendientes con el día del negocio, obtenidos del conjunto completo autorizado, no del primer lote de25 trabajos. Si hay límite o fallo, señalarlo, no reemplazar por ceros. Prioridades paginadas con orden estable por fecha/prioridad/ID; el listado completo conserva su paginación. Un trabajo puede tener varias etiquetas, pero una sola tarjeta. Resumen y prioridades no son una automatización en segundo plano ni una bandeja persistida de avisos.

La comparación del día utiliza `businesses.timezone`, no la zona del teléfono ni UTC por defecto. La fecha prevista se compara como fecha sin hora. Se excluyen entregados/cancelados de prioridades; se conservan en historial/listado.

## Verificación por efectos

1. Matriz de estados completa, motivos de detención/cancelación/reapertura, entrega válida, fechas futuras/anteriores y no-op.
2. Cambiar/quitar estimación, dejarla vacía, fecha vencida y zona horaria del taller.
3. Reintento/rollback/conflicto de versión, respuesta tardía y borrador tras reinicio.
4. Otro taller, persona sin perfil/membresía, anónimo y UPDATE directo rechazados.
5. Replay de entrega no reinicia garantías; estimación no afecta entrega/garantía/pagos.
6. Inicio con más de una página, datos vacíos frente a datos no disponibles y una única tarjeta por trabajo con varias prioridades.

Las pruebas de dominio no acreditan RPC, RLS, persistencia real, interacción móvil ni concurrencia entre conexiones.

## Implementación del guardado

[SQL11](../sql/11_seguimiento_trabajos.sql) extiende SQL10 sin reemplazar SQL00–10: añade `jobs.delivered_on`, recibos privados y rol `work_tracking_followup_writer` limitado a columnas de seguimiento y eventos. `SupabaseFollowup` valida identidad y resultado; `FollowupDraftStore` conserva captura e intención congelada. La pantalla de detalle usa `FollowupPanel`.

### Acciones rápidas de estado

`followupActions` traduce la matriz canónica a una acción principal y opciones secundarias; no agrega transiciones ni cambia RPC/SQL11. Iniciar (`new→in_progress`), Terminar (`in_progress→completed`) y Continuar (`blocked→in_progress`) guardan directamente con un toque. Entregar (`completed→delivered`) abre captura de fecha efectiva (día del taller por defecto, editable) y confirmación. Detener pide motivo sin confirmación adicional; cancelar y reabrir requieren motivo y confirmación. Reabrir desde Terminado vuelve a En proceso y desde Cancelado a Recibido; Entregado no ofrece reapertura ordinaria.

El destino es fijo y explícito en la captura, sin selector de todos los estados ni botón Anterior ambiguo. No habilitar `in_progress→new`, ajeno a la matriz. Los borradores existentes conservan su destino y sus datos; reemplazarlos utiliza los datos actuales y mantiene destino solo si sigue permitido.

Antes de abrir una confirmación se normaliza y valida la captura con las mismas reglas del guardado. Un motivo vacío o con solo espacios permanece en el formulario, con error junto al campo; cada rechazo reiterado vuelve a enfocarlo mediante la señal compartida de intento. Editar limpia el error. Esta comprobación no congela intención ni escribe remotamente; el guardado vuelve a validar antes de persistir la intención y llamar al RPC.

La fecha estimada también recibe la señal de intento para recuperar foco ante rechazos idénticos reiterados. Mantiene las reglas de calendario y fecha no anterior a recepción; corregir limpia el feedback sin guardar. Vacío sigue siendo una petición válida para quitar la estimación, no un error obligatorio.

Las acciones directas usan el mismo guardado: bloqueo síncrono frente a doble toque, intención persistida antes de RPC, versión optimista y limpieza condicional tras resultado confirmado. Un fallo conserva borrador/intención para reintentar; no genera otra clave automáticamente. Acciones visualmente compactas siguen `ActionButton` con área mínima48dp, sin animaciones ni estilos independientes.

La lectura de seguimiento es separada del listado/detalle existente: consultar la columna nueva no rompe los trabajos de una instalación anterior, y los controles señalan la preparación necesaria. La fecha estimada continúa en el campo existente. Servicios/insumos no se marcan realizados al terminar/entregar; las condiciones de garantía se consultan con la fecha efectiva del trabajo. No se calculan vencimientos en este corte.

## Consulta de Inicio

[SQL12](../sql/12_inicio_taller.sql) instala `read_workshop_home(p_request jsonb)` como **SECURITY INVOKER**: conserva RLS y SELECT del usuario autenticado, sin rol privilegiado nuevo ni escritura. Requiere SQL11. La app conserva los recorridos existentes si este RPC aún no está instalado; Inicio muestra preparación pendiente y permite abrir Trabajos/Nuevo trabajo.

Petición: `{business_id, cursor: null | {day, rank, date, id}}`. Respuesta: `business_id`, `day` del taller, `total`, `counts` para los seis estados, `priority_count`, `items` y `next_cursor`. Los contadores y la página se obtienen en una sola consulta sobre el conjunto autorizado. No existen totales aproximados derivados de las veinte tarjetas.

| Orden | Condición principal | Etiquetas adicionales |
|---|---|---|
| 0 | Estimación anterior al día del taller | Detenido/Listo para entregar si corresponden |
| 1 | Detenido | Entrega prevista hoy si corresponde |
| 2 | Estimación igual al día del taller | Listo para entregar si corresponde |
| 3 | Terminado | Listo para entregar |

Dentro de cada prioridad se ordena por fecha estimada (sin fecha al final) e ID ascendente. Una tarjeta puede incluir varias etiquetas, sin duplicar el trabajo. Páginas de veinte y consulta de veintiún filas para determinar continuidad. Cursor validado y ligado al día del taller: cambio de día devuelve `DAY_CHANGED`; Actualizar/Reintentar vuelve a la primera página. No se promete una instantánea congelada entre páginas: cambios de estado/fecha durante navegación requieren actualizar.

`WorkshopReader.home` reautoriza persona/taller y valida datos, sumas, fechas, orden, claves y pertenencia. Fallo de red mantiene únicamente el contenido de la misma consulta con advertencia; ausencia de datos no se convierte en ceros. Cambio de persona/taller/cursor no conserva tarjetas anteriores. Al volver a Inicio se vuelve a consultar; no hay cron, suscripciones ni notificaciones automáticas.

Inicio es la primera pantalla del modo Supabase. Los cuatro contadores activos abren Trabajos filtrado en la consulta de BD; filtros de los seis estados y Todos reinician paginación. Tarjeta compartida `JobCard`, acciones `ActionButton` y estados `DataState` mantienen Paper y estilos globales. El formulario compartido depende solo de navegación atrás/dispatch, no del conjunto de rutas de una aplicación concreta. No se implementa Inicio en el modo local explícito ni chip de pagos sin movimientos persistidos.
