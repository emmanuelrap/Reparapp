# Pagos y anticipos del trabajo

## Recorrido y límites

Detalle → Registrar pago → importe MXN positivo, fecha del taller editable, método opcional y nota bajo Agregar nota. El anticipo es un abono normal; no insertar un concepto ni un pago cero. Propietario y operador registran abonos; solo propietario anula un registro con motivo y confirmación. La anulación corrige el registro, **no devuelve dinero**. Devoluciones reales, bancos, CFDI, contabilidad y suscripciones fuera de este corte.

Resumen sobre **total registrado actual**, no presupuesto aceptado ni total acordado. Incluye servicios solicitados/realizados y materiales a precio al cliente; excluye costo interno. No existe doble inclusión: cada línea es cobrable independiente en este corte; materiales incluidos deben conservar precio explícito0, no un precio duplicado. Futura aceptación de presupuesto/ajustes acordados requiere su contrato propio.

Sin líneas o con precios NULL: total incompleto, saldo sin determinar y ningún chip Pagado. Cero explícito sí es precio conocido. Con total completo: saldo=total−abonos netos, distinguir Sin pagos, Pago parcial, Pagado y Saldo a favor; total0 sin abonos se presenta Sin importe por cobrar. El resumen se recalcula al editar conceptos; nunca modificar abonos pasados para ajustarlos. Estados operativos independientes; entregar/cancelar no cobra ni devuelve. Se permite cobrar entregados; no registrar nuevos abonos en cancelados. Anular sigue disponible en cualquier estado.

## Datos y RPC

SQL13 incremental trasSQL12, sin reemplazar módulos anteriores. `job_payment_entries`: UUID, business_id/job_id, kind payment/void, importe positivo en centavos, paid_on, method cash/transfer/card/other/NULL, note, relates_to para anulación, reason para anulación, actor/fecha del servidor. FK compuestas impiden cruzar trabajos/talleres; índice único impide anular el mismo abono dos veces. Libro append-only: no UPDATE/DELETE.

`write_job_payment(p_request jsonb)`: action record/void, business_id/job_id/operation_key; record añade amount_cents(1–100000000),paid_on(fecha real no futura),method y note opcionales; void añade payment_id y reason obligatorio. Rechazar desconocidos/actor enviado. Motivo/nota hasta2000. Máximo500 movimientos y600 eventos por trabajo, sin truncar historial.

Autenticar perfil/membresía, comprobar propietario antes de void, reservar recibo privado por taller/actor/clave y hash canónico; replay precede estado vigente y efectos. Bloquear trabajo para serializar historial, revalidar membresía/rol y referencia. Insertar movimiento, incrementar versión del trabajo (no estado) y evento payment_recorded/payment_voided como acción de job_details_updated, finalizar recibo en la misma transacción. Respuesta ok/replayed/data: entry completa y job_version. No exige versión del trabajo para registrar dinero efectivamente recibido; la intención es independiente del presupuesto en edición. Segundo void con otra clave: ALREADY_VOIDED; misma clave/payload replay inmutable.

Rol escritor NOLOGIN/NOSUPERUSER/NOBYPASSRLS limitado a columnas de auditoría del trabajo, SELECT/INSERT del libro e historial y recibos. API autenticada solo SELECT/RPC con RLS, sin grants Auth ni escritura directa. La anulación copia importe/fecha/método del abono original; servidor asigna relación y signo al calcular neto.

`read_job_payments(p_request jsonb)` SECURITY INVOKER/RLS; resumen e historial del mismo snapshot, validación de ámbito/calendario/importes y límites. Devuelve business_id,job_id,job_version,status,day,total_registered_cents,item_count,unpriced_count,paid_cents y entries ordenadas por fecha de registro/ID. Cliente recalcula saldo/chip, valida suma del libro y correspondencia de void antes de mostrar. No inferir pago por estado operativo ni usar totales de una página.

## Resumen financiero del listado

SQL36 incremental trasSQL13 incorpora `read_job_payment_summaries(p_request jsonb)`, SECURITY INVOKER y RLS existentes. Solicitud exacta: `business_id` y `job_ids` (1–20 UUID únicos). Solo cuenta con perfil y membresía activa; rechaza trabajos ausentes/ajenos sin devolver un lote parcial. No escribe datos ni modifica membresías. Las sumas de conceptos y movimientos se agrupan por separado para evitar multiplicación por joins; versión, estado y totales comparten un snapshot de sentencia. Usa los índices existentes por negocio/trabajo; límites500conceptos/500movimientos por trabajo.

Respuesta: `business_id`, `day` del negocio e `items`, cada uno con `business_id`, `job_id`, `job_version`, `status`, `item_count`, `unpriced_count`, `total_registered_cents`, `paid_cents`, `entry_count`. Total registrado/redondeo y abonos netos siguenSQL13; no equivale al presupuesto aceptado. La lista envía únicamente IDs de su página vigente y realiza una RPC por lote, no por tarjeta; página vacía no realiza RPC. Revalida identidad/acceso antes y después de consultar.

Cliente exige ámbito, conjunto exacto sin duplicados, versión/estado coincidentes con la lista y cantidades/importes enteros seguros dentro de los límites. Cancela/oculta respuestas obsoletas al cambiar cuenta, negocio, página, filtro o versión; no retiene importes tras error. Actualizar/reintentar relee trabajos y después su lote. Un error presenta un único aviso sin bloquear la lectura del listado; si la función no está instalada, indica que se puede consultar Cobros en el detalle, sin inventar saldo cero.

Cada tarjeta muestra estado del pago y saldo pendiente/a favor, o saldo sin determinar si faltan conceptos/precios. Total explícito0 sin abonos es Sin importe por cobrar; entregar/cancelar nunca significa Pagado. No se suman tarjetas para representar finanzas de todo el negocio. Instalación remota y consulta positiva real son gates separados de las pruebas locales.

## Recuperación del detalle y verificación

Borrador aislado por actor/taller/trabajo y modo Supabase. Persistir intención exacta antes de enviar. Bloqueo síncrono frente a doble toque; respuesta incierta conserva intención congelada y solo permite reintentar misma clave. Confirmar efecto/alcance antes de limpiar con clave coincidente. Rechazo definitivo permite corrección; descarte/reemplazo confirmado, nunca mientras resultado incierto. Consulta fallida no muestra saldo cero ni habilita escrituras sobre información desconocida.
Una cadena vacía presente en el almacenamiento del borrador no equivale a ausencia: las lecturas, escrituras y limpiezas condicionadas la rechazan y conservan.
Antes de sustituir, liberar o limpiar por operación un borrador existente, se valida su estructura y el alcance de su intención con el mismo decodificador de lectura; datos inválidos no se tratan como una captura sin operación pendiente.
La nueva captura también se valida antes de escribir y se serializa al solicitar la operación, para que una edición posterior no modifique el contenido ya encolado.
Las operaciones de comparación también fijan la captura base y la condición de la captura nueva al solicitarlas; una mutación posterior del objeto no puede autorizar sustituir o descartar una versión distinta.
La sesión de edición fija asimismo las capturas de reemplazo o descarte antes de ponerlas en su cola.
La sesión local no adopta una lectura o respuesta tardía de un ámbito anterior después de reinicializarse para otro trabajo. Una operación de almacenamiento anterior que ya comenzó puede haber tenido efecto en su propio ámbito y requiere su recuperación normal.

Pruebas: anticipos antes de líneas, precio desconocido/cero, múltiples abonos/parcial/cubierto/crédito, anulación sin borrado, replay/hash/rollback, operador/propietario, revocación/otros talleres/anónimo/direct-write, cierre independiente, fecha del taller, límite explícito. PostgreSQL local y mocks no acreditan JWT/PostgREST o interacción Android.
