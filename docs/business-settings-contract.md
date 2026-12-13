# Ajustes del negocio

## Giro

La misma pantalla permite al propietario cambiar el giro de reparación y mantenimiento; el operador solo consulta. Valores iniciales, conservación de fichas y permisos pertenecen al [contrato de reparación](repair-business-contract.md).

## Uso

**Inicio / Trabajos → Ajustes del negocio** permite consultar contacto, dirección, firma y cuatro plantillas compartidas. El propietario los edita; el operador únicamente consulta y los utiliza al preparar mensajes. Los permisos se comprueban en la operación del servidor, no solo mediante botones.

Nombre, moneda y zona horaria se consultan desde la ficha del negocio; este formulario no los cambia. Evita recalcular fechas/garantías o crear otra identidad de taller. Las condiciones predeterminadas de cada servicio y pieza se mantienen en sus catálogos; no se reemplazan por un plazo global.

| Dato | Límite y comportamiento |
| --- | --- |
| Teléfono de contacto |40 caracteres; se agrega a la firma, no reemplaza el destinatario. |
| Dirección |500 caracteres. |
| Firma |200 caracteres; vacío usa el nombre del taller. |
| Plantilla recepción/avance/detención/terminación |2,000 caracteres cada una; vacío usa el texto inicial de la app. |
| Resumen incluido por defecto |Aplica a mensajes nuevos; se puede desmarcar en cada mensaje. Inicialmente desactivado. |

Por compatibilidad, `{vehiculo}` representa la descripción del bien recibido (también dispositivo/equipo/artículo) y `{taller}` representa el nombre del negocio. No renombrar estas variables en plantillas guardadas.

Variables de plantilla: `{cliente}`, `{vehiculo}`, `{taller}`. Se sustituyen una sola vez como texto literal. Otras variables, llaves incompletas o anidadas no se guardan. Para evitar que una expansión desborde el mensaje, el texto expandido con valores máximos de200 caracteres por variable debe caber en3,000 caracteres; firma/contacto tienen espacio adicional. La captura admite escribir una variable incompleta y recuperarla antes de validar el guardado.

Guardar ajustes no modifica mensajes ya redactados, último contenido preparado, conceptos, compras, pagos, garantías o trabajos históricos. Aplicar otra plantilla a un mensaje pide confirmación. No genera cargos ni activa IA o mensajes automáticos.

Cuando el guardado se confirma y la captura local se limpia o se comprueba ausente, la vista consultiva muestra «Ajustes guardados». Descartar una captura no muestra esa confirmación. Si la limpieza sigue incierta, permanece el aviso específico y se pide reconsultar.

El registro inicial permite capturar el teléfono opcional y reutiliza este mismo almacenamiento y RPC, sin otra columna de contacto. Secuencia, versión inicial y recuperación de guardados parciales: [registro del propietario](repair-business-contract.md#guardado-del-contacto-inicial).

## Persistencia y recuperación

SQL21 crea `private.business_settings`, recibos y auditoría; no expone tablas a clientes. Antes del primer cambio se consultan campos vacíos y versión0, sin insertar por una lectura. RPCs `read_business_settings` / `write_business_settings` usan el rol limitado sin login ni acceso al esquema Auth, con RLS y aislamiento por taller.

Escritura: `business_id`, `operation_key`, `expected_version`, `fields` completos. Campos desconocidos se rechazan. Propietario activo con perfil requerido; operador activo puede leer. Cambios usan lock por taller, versión incremental y evento before/after atómico. No-op conserva versión. El recibo vincula actor, taller, operación y hash canónico; replay requiere permiso vigente y no repite efecto. No se conceden escrituras directas ni acceso a auditoría/recibos.

La captura y petición pendiente se conservan por actor/taller en el almacenamiento existente. Se persiste la intención antes de la llamada y se bloquean cambios durante resultado incierto. Reintentar reutiliza la misma operación; solo una respuesta que confirme campos/versión/alcance permite limpiar. Conflicto confirmado conserva los campos, libera la intención y permite **Descartar captura y actualizar**; no mezcla automáticamente versiones. Fallos de recuperación no crean una captura vacía.

Al volver del editor conservando el borrador se consulta de nuevo el negocio. Si después se recupera una captura basada en una versión anterior a la consultada, se señala la diferencia y se indica cómo conservar o copiar los datos antes de descartar; no se combina ni aplica el borrador automáticamente. El guardado de una captura antigua sin intención pendiente queda deshabilitado, también desde que se recibe un rechazo definitivo por versión; un intento pendiente conserva la posibilidad de comprobarse con la misma solicitud.

Antes de sustituir el borrador local se valida el snapshot tomado al solicitar la escritura: versión, campos y límites, además de negocio/versión/contenido de la intención si existe. Una captura inválida o no serializable se rechaza sin sustituir la anterior. Sin intención se conservan espacios y variables incompletas exactamente; la validación completa de variables corresponde al guardado. Lectura y escritura comparten las comprobaciones de integridad.

La comparación para descartar o reemplazar usa copias de los valores entregados al iniciar la operación; una modificación posterior de esos objetos no cambia qué captura se autorizó descartar o reemplazar. Esta protección y la cola de ajustes operan dentro del mismo proceso, no sustituyen una operación atómica entre procesos.

Solo una ausencia indicada por el almacenamiento equivale a no tener captura; un valor presente pero vacío se considera corrupto. La recuperación informa el fallo y no lo reemplaza ni elimina silenciosamente.
Si no se puede recuperar la captura, el editor permite reintentar o salir sin modificarla. Si existe una copia en pantalla por conflicto, avisa que solo permanece allí para que pueda copiarse antes de salir.

Cuando una edición no confirma su conservación local, se mantiene una copia temporal en memoria separada por cuenta y negocio. Al volver a ajustes, el propietario puede verla y copiarla también desde la vista de consulta, aunque la lectura de ajustes haya funcionado; no se aplica automáticamente al formulario ni sustituye la captura persistida. Esta copia no sobrevive al cierre o reinicio de la app. Descartarla exige una confirmación que advierte que podría ser la única versión; cancelar conserva la copia.

Si SQL21 no está disponible, Mensaje al cliente conserva el modo manual y textos iniciales sin fingir que los ajustes se cargaron. Un fallo de consulta muestra reintento; nunca reemplaza un borrador existente. La instalación remota es manual y separada de las pruebas PostgreSQL desechables.
