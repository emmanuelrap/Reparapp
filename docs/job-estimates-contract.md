# Presupuesto y autorización

Desde el detalle, selecciona servicios solicitados e insumos todavía no usados con precio definido y crea una versión del presupuesto. El propietario registra la respuesta del cliente: **aceptado**, **rechazado** o **solicita cambios**, junto con el medio de respuesta. Una revisión posterior crea otra versión pendiente; nunca modifica la anterior.

Si aparecen servicios después de la recepción, usa **Agregar servicios por realizar** dentro del mismo panel. Reutiliza el selector/captura de recepción y guarda un borrador local. Si falla el guardado local mientras la captura sigue abierta, se conserva lo escrito en pantalla y se ofrece reintentar su guardado sin sustituirlo por la versión anterior; salir antes de conseguirlo puede perder esos cambios. Crea conceptos solicitados, no realizados; acepta precio pendiente, pero exige definirlo antes de incluirlos en un presupuesto. La captura permite quitar líneas antes de enviar, sin eliminar conceptos ya guardados. El catálogo no se cambia desde este recorrido.

## Límites del recorrido

- El presupuesto es una copia de nombres, cantidades, unidades y precios al cliente. No publica costos, notas internas ni credenciales.
- No marca servicios realizados, no consume insumos, no cobra ni cambia el estado del trabajo. La ejecución se registra en los conceptos existentes.
- La respuesta la registra el propietario; no es una firma digital ni una aceptación autenticada por el cliente.
- Solo se responde a la última versión pendiente. Un presupuesto aceptado no autoriza conceptos añadidos o cambiados después. La pantalla indica diferencias con la copia vigente.
- Trabajos entregados/cancelados no admiten nuevas versiones o respuestas. El historial permanece consultable.
- Importes MXN en centavos; cantidades en milésimas; cada línea se redondea al centavo antes de sumar. Precio cero permitido; precio ausente impide presupuestar.

## Persistencia y permisos

SQL30 crea tablas privadas append-only de presupuestos, respuestas y recibos. Miembros activos consultan; solo propietario crea/responde. RPCs `read_job_estimates` y `write_job_estimate` revalidan identidad/pertenencia antes de cualquier replay. No hay escritura directa desde el cliente. Bloqueo de trabajo, versión esperada y versiones de conceptos impiden congelar una captura obsoleta. Máximo 100 líneas/versiones por trabajo; alcanzar el límite se informa, no se trunca.

Una intención actor/negocio/trabajo se guarda antes del envío y se conserva ante resultado incierto. El reintento usa exactamente el mismo payload y clave; una respuesta confirmada permite limpiar la intención. Los conflictos confirmados requieren actualizar y crear otra intención, no modificar la anterior. `write_job_estimate` también admite `add_services`: máximo 20 servicios por operación y 500 conceptos por trabajo, auditoría y recibo atómicos con el incremento de versión del trabajo.

Una intención local vacía o una captura de servicios ilegible no se interpreta como ausencia ni se sobrescribe o elimina automáticamente. La solicitud en cola conserva sus datos al iniciarse; estas comprobaciones locales no garantizan exclusión entre procesos.

Al reintentar la recuperación local en web, el foco vuelve al aviso si falla o al encabezado si se recupera, sin desplazar a quien ya pasó a otro control ni recuperarlo al ocultar la sección o salir de la ruta.

## Exportación y resumen

SQL30 añade resumen financiero y de reclamaciones, sin sustituir las prioridades existentes. Saldo: total registrado de conceptos solicitados/realizados menos pagos no anulados, según el contrato de pagos, excluyendo cancelados. No usa el presupuesto aceptado. Sin conceptos o con precio ausente se muestra un trabajo sin total definido, no saldo cero. Añadir un servicio solicitado con precio cambia ese total registrado, pero no crea un abono.

Exportación JSON solo para propietario, con advertencia explícita de datos privados. Es una copia de consulta con fecha, negocio y versión de formato; **no** es backup de Supabase, ni incluye Auth, objetos Storage, archivos o recibos internos. No hay botón de restaurar/importar. Rechaza conjuntos que superen 10 000 filas por sección; nunca entrega un archivo parcial silencioso. Respaldo remoto y restauración aislada continúan como operación de infraestructura pendiente.
