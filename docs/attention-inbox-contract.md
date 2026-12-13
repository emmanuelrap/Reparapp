# Avisos y recordatorios internos

## Recorrido

**Inicio → Avisos y recordatorios** reúne entregas previstas para hoy o vencidas, trabajos detenidos, terminados pendientes de entregar, reclamaciones abiertas y recordatorios del equipo. **Detalle → Agregar recordatorio** registra título y fecha para ese trabajo.

- **Abrir trabajo** lleva al registro relacionado.
- **Marcar atendido** retira el aviso compartido para todo el equipo; no cambia estado del trabajo, reclamación ni pagos.
- **Recordar mañana** pospone un aviso actual según la fecha del negocio. Los futuros muestran **Programado**.
- Atender y posponer siguen siendo acciones de un clic. Solo después de confirmar guardado y limpieza local aparece **Aviso marcado como atendido** o **Aviso pospuesto al [fecha]**, con el trabajo relacionado. Una respuesta incierta conserva el cambio pendiente y muestra error/reintento, no una confirmación de éxito.
- Crear o reintentar un recordatorio utiliza el mismo destino estable de foco para error general y resultado confirmado. El éxito muestra fecha y trabajo; no duplica el mensaje del borrador. Una validación de campo conserva su ayuda junto al campo. `commitAttentionChange` centraliza la secuencia preparación local → intención → recibo → limpieza de captura → limpieza de intención; su promesa no resuelve antes de completar esa secuencia.
- En web, el resultado recibe el foco cuando el botón de la acción desaparece o pierde el foco al guardarse; Tab permite continuar desde ahí. No se roba el foco si la persona ya pasó a otro control ni después de abandonar la pantalla. Actualizar el listado no repite ese salto. Android utiliza anuncio accesible del resultado; iOS añade anuncio de accesibilidad cuando la pantalla está activa (verificación real en dispositivo pendiente).
- **Reintentar** una consulta del listado, lectura de intención o recuperación/escritura del borrador tiene un destino estable: error si vuelve a fallar, encabezado de la pantalla si se recupera. El salto espera el resultado, se cancela al salir y respeta otro control que ya tenga foco. La primera consulta y el autosave ordinario no toman ese foco. Las validaciones de título/fecha recuperan el campo incluso cuando se repite el mismo error. Descartar una captura con éxito retira su validación obsoleta; si falla el descarte, conserva captura y feedback.
- La fecha manual está entre hoy y diez años posteriores. El título es obligatorio, hasta 200 caracteres. Máximo 500 recordatorios abiertos por negocio.
- Un recordatorio manual continúa hasta atenderse, incluso si se cerró el trabajo. No se borra silenciosamente por ese cierre.

Los avisos se recalculan al consultar. No son notificaciones push ni WhatsApp. Cerrar la app no elimina recordatorios o aplazamientos; tampoco ejecuta un envío externo.

## Evitar duplicados y conservar contexto

Cada señal automática tiene clave y huella: entrega por fecha estimada, estado por última transición, reclamación por su versión. Atender una señal no oculta hechos posteriores diferentes. Cambiar otros datos sin cambiar esa huella no repite el aviso. Los controles son compartidos por negocio, no personales.

Antes de guardar se conserva una intención por identidad/negocio. Una respuesta incierta se reintenta con la misma clave. No se sobrescribe una intención pendiente ni una captura corrupta. El servidor comprueba membresía activa incluso antes de devolver un recibo; versión obsoleta requiere actualizar.

El journal congela título, fecha y demás datos al solicitar guardado, antes de esperar su cola local. Mutar el objeto de captura mientras hay otra lectura pendiente no cambia esa intención.

### Borrador automático del recordatorio

- Al editar título o fecha, se conserva una captura local por cuenta, negocio y trabajo. Volver al formulario recupera los textos exactos, incluso título sin terminar o fecha vacía/incompleta. La fecha inicial, antes de editar, corresponde al día del negocio; una fecha borrada por la persona no se sustituye por hoy.
- **Borrador guardado** aparece solo después de confirmar la escritura local. Un fallo conserva la captura visible y ofrece reintentar; una lectura corrupta bloquea su sustitución. La recuperación termina antes de habilitar los campos.
- **Descartar borrador** pide confirmación; **Conservar borrador** cancela sin modificarlo. El descarte limpia solo la captura coincidente y no elimina recordatorios registrados. Al volver no se recrea automáticamente un borrador vacío.
- Si no se puede descartar, el reintento vuelve a intentar el descarte y no guarda el texto. También se puede consultar la captura local guardada sin modificarla: la captura que se estaba viendo queda como referencia en pantalla únicamente durante esa sesión. Mientras el descarte esté sin resolver, la edición del borrador se bloquea sin impedir atender otros avisos.
- Antes de crear el recordatorio se confirma la captura local y después la intención congelada. Si hay una intención pendiente, no se permite editar ni descartar: **Reintentar cambio** utiliza los mismos datos y clave. Tras confirmación se retira solo el borrador coincidente; un fallo de limpieza mantiene la intención para reintentar, sin generar otra creación.
- Atender o posponer otros avisos no limpia los campos del nuevo recordatorio. Captura e intención son mecanismos separados; escribir el borrador no hace una petición de creación ni envía notificaciones.

`AttentionDrafts` utiliza `attention-draft-v1` y el adaptador local existente. La cola compartida entre instancias permite que una pantalla que vuelve espere las escrituras de su instancia anterior; los datos se congelan al invocar cada escritura. **Web: conserva navegación y recarga en la misma pestaña, no su cierre ni otros dispositivos.** Nativo utiliza el almacenamiento seguro existente; el reinicio real del proceso móvil todavía requiere verificación en dispositivo. No hay sincronización automática del borrador con el servidor ni garantía de coordinación entre pestañas.

Cada editor conserva una base confirmada y compara esa base antes de escribir. Si otra instancia del mismo proceso cambió la captura, la edición visible se conserva y se solicita consultar la guardada; no se sustituye automáticamente. La comparación y la cola son locales al proceso, no una garantía entre procesos o dispositivos.

Una intención local presente pero vacía o corrupta no se interpreta como ausencia ni se reemplaza o elimina automáticamente. Si falla la preparación de la captura antes de crear un recordatorio, no se registra intención ni se envía la creación.

Errores de transporte de consulta/guardado se normalizan como resultado no confirmado; no descartan la intención ni generan otra clave. El adaptador rechaza avisos cuyo tipo no coincide con el prefijo de su clave. Una actualización utiliza el día devuelto por el negocio; una consulta cancelada no entrega resultados tardíos.

## Contrato técnico

[SQL29](../sql/29_avisos_reemplazos.sql), una sola transacción después de SQL28.

| RPC | Campos | Resultado |
| --- | --- | --- |
| `read_attention_inbox` | `business_id`, `after_key` nullable | `{business_id,day,entries,next_key}`, máximo 50, cursor por clave con orden C. |
| `write_attention` | `business_id`, `job_id`, `operation_key`, `action`, `notice_key`, `fingerprint`, `expected_revision`, `title`, `scheduled_on` | `{ok,replayed,data}`; creación o actualización y recibo atómicos. |

`create` exige título y fecha; clave/huella/versión nulas. `done` exige referencia y revisión vigentes, título/fecha nulos. `snooze` exige referencia, revisión y fecha posterior a hoy; título nulo. Recibo exacto puede reproducirse después de esa fecha sin crear un recordatorio nuevo.

Tablas privadas `manual_reminders`, `attention_controls`, `attention_receipts`; RLS y RPC del rol limitado de reclamaciones. Sin lectura/escritura directa de cliente, acceso anónimo, nuevas credenciales o permisos de actualización de trabajos. Orden por clave permite paginar sin un listado ilimitado; la lectura no es una foto transaccional entre páginas.

Verificación local: `node sql/tests/check_attention_runtime.mjs`; evidencia de conexión y estado operativo en [plan](implementation-plan.md).
