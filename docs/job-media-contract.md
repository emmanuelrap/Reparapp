# Fotos y videos del trabajo

**Objetivo:** conservar evidencias privadas del equipo, vehículo o artículo recibido, su recepción y el avance, sin retrasar el registro del trabajo. Uso: [FL-13](functional-flows.md#fl-13--fotos-y-videos). Estado y pruebas: [plan](implementation-plan.md#fotos-y-videos--2026-10-06).

## Límites y preparación

| Archivo | Preparación | Límite de guardado |
| --- | --- | --- |
| Foto | JPEG, lado mayor hasta 1600 px, calidad 0.8; no ampliar una foto pequeña | 5 MiB |
| Video normal | Hasta 1080p; encuadre horizontal hasta 1920×1080 o vertical hasta 1080×1920; bitrate objetivo 2.5 Mbps | 30 segundos y 20 MiB |
| Video «Ahorrar datos» | Hasta 720p; bitrate objetivo 1.5 Mbps | 30 segundos y 20 MiB |

- Conservar proporciones, orientación y audio existente. No agregar audio a un original silencioso ni mejorar artificialmente su resolución.
- 8–12 MB para 30 segundos en 1080p es una referencia, **no un tamaño garantizado**. Movimiento, codec y dispositivo afectan el resultado; validar el archivo final.
- Original de entrada hasta 100 MiB; máximo 20 adjuntos por trabajo, incluidas reservas pendientes. Límites centralizados en `domain/job-media.ts` y reproducidos como constraints del SQL14.
- Identificación de lo recibido admite foto; recepción y avance admiten foto o video. El identificador interno `vehicle` se conserva por compatibilidad. Descripción opcional hasta 500 caracteres.
- Android/iOS: compresión local antes de subir; la librería de video requiere un binario propio de desarrollo/producción, no Expo Go. Captura sin permiso no continúa; el operador puede usar galería o revisar ajustes.
- Web: fotos reducidas mediante canvas; **no hay transcodificación de video**. Aceptar MP4 reproducible que ya cumpla duración, tamaño y resolución del modo elegido. No presentar un original como «comprimido».
- La selección web indica «Original hasta 1080p/720p»: valida el archivo existente, no lo reduce. La preparación muestra «Video original validado»; «Ahorrar datos» se reserva para la compresión nativa. Descartar está en Opciones de la captura y exige confirmar, sin habilitar descarte de una reserva pendiente.

## Persistencia y recuperación

```mermaid
flowchart LR
    A[Elegir archivo] --> B[Guardar original local]
    B --> C[Preparar y revisar]
    C --> D[Congelar ID y datos]
    D --> E[Reservar registro pendiente]
    E --> F[Subir objeto sin reemplazo]
    F --> G[Confirmar tamaño y tipo]
    G --> H[Registro listo]
    F --> I[Reintentar mismo ID]
    I --> E
```

- Borrador único por usuario/taller/trabajo. Android conserva copias en el directorio privado de documentos de la app y metadatos en almacenamiento seguro; web conserva archivos y metadatos en IndexedDB del origen/perfil del navegador.
- Si falla preparación, conservar el original local. Cambiar calidad invalida la preparación anterior. Las versiones preparadas usan la huella como parte de su ruta local, para que otra preparación no reemplace sus bytes; se siguen leyendo rutas anteriores. Antes de reservar, se puede descartar con confirmación sin tocar la galería.
- Las ediciones comparan su captura con la última versión confirmada. En web, comparar y guardar o descartar ocurre en una transacción de IndexedDB; ante un conflicto se conserva la captura almacenada y se ofrece una copia temporal de los datos no guardados. La coordinación nativa entre procesos no está acreditada.
- Pueden quedar versiones preparadas sin referencia tras cambiar la preparación o por conflictos. No eliminarlas mediante un barrido que pueda afectar otra operación activa; la limpieza segura está pendiente en [pendientes](pendientes.md).
- La limpieza de la captura valida las referencias locales antes de eliminar archivos, incluida la coincidencia entre la huella y la ruta de una versión preparada. En web verifica el borrador y borra el original y el preparado en una transacción IndexedDB; conserva los archivos si el mismo identificador ya está guardado de nuevo o el borrador no puede interpretarse. Las vistas, lecturas y preparaciones web participantes retienen una reserva compartida y la limpieza requiere exclusión; sin Web Locks se conserva el archivo. En nativo, vistas, preparación, lectura y persistencia de la referencia usan reservas dentro de la misma ejecución; la limpieza comprueba también el borrador bajo la cola local. Estas protecciones no coordinan procesos independientes y los borrados nativos no son atómicos. Pestañas antiguas y otros procesos nativos no participan en esta coordinación.
- Antes del primer efecto remoto, persistir el payload y archivo preparado. Desde entonces bloquear cambios/descarte; reintentar el mismo ID, ruta y contenido. Si falta el archivo local o su tamaño o huella no coinciden, detener el reintento y conservar la captura para revisión; distinguirlo de un fallo de almacenamiento o conflicto de reserva remota. No interpretar timeout, conflicto de objeto o HTTP 200 aislado como carga confirmada.
- Solo una consulta que devuelva ausencia explícita permite preparar una reserva nueva; una respuesta malformada no se interpreta como archivo inexistente y no habilita carga.
- Si falla el descarte local antes de confirmarse, se cierra la confirmación, se muestra el error y se conserva la captura sin intentar limpiar el archivo.
- Una captura multimedia presente pero vacía, o con preparación o intención de tipo inválido, se conserva sin sustituirla ni borrarla automáticamente. Las decisiones locales comparan la captura congelada al iniciarse.
- Al reintentar su recuperación en web, el foco vuelve al aviso si falla o al encabezado de Fotos y videos si se recupera, sin desplazar a quien ya haya pasado a otro control ni recuperar foco después de salir de la ruta.
- Después de confirmar `ready`, limpiar únicamente la captura de ese ID. Si falla limpieza, el adjunto remoto no se deshace. Actualmente la referencia para reintentar la limpieza no se conserva de forma durable tras retirar la captura; un fallo o interrupción puede dejar archivos locales sin recuperar. El límite y la coordinación necesaria permanecen en [pendientes de archivos](pendientes-archivos-2.md). Desinstalar la app/borrar sus datos o limpiar IndexedDB elimina las capturas no subidas; no es respaldo ni sincronización entre dispositivos.
- La reserva, los bytes de Storage y la confirmación son **tres efectos**, no una transacción distribuida. Una reserva pendiente no es evidencia disponible ni una carga completada.
- Antes de reservar, cargar, finalizar, firmar una URL o descargar bytes, volver a verificar identidad y acceso; si cambian entre pasos, detener el siguiente efecto cuando aún sea posible. Cada efecto ya iniciado puede haberse aplicado y debe conciliarse. La comprobación no es atómica con el transporte y no sustituye las políticas del servidor.
- Antes de devolver un listado, una URL privada o un guardado confirmado, revalidar identidad y acceso. Si cambian durante la operación, rechazar el resultado y conservar la intención local: el efecto remoto puede existir; su autor podrá reconciliar el mismo ID al recuperar acceso. Un listado cancelado no se inicia ni entrega resultados tardíos aunque el transporte ignore la señal.

## Datos y seguridad — SQL14

`public.job_media`: ID, negocio/trabajo, autor/fecha, tipo/categoría/descripción, ruta, MIME, tamaño, dimensiones, duración, huella SHA-256 y estado `pending | ready`.

- FK compuesta al trabajo del mismo negocio. Ruta fija `business_id/job_id/media_id.jpg|mp4`; sin nombres personales.
- Propietario y operador activos pueden reservar. Solo el autor puede finalizar. Metadatos inmutables; únicamente `state` tiene UPDATE API. No DELETE ni sobrescritura desde app.
- Bucket `workshop-media` privado, JPEG/MP4 y 20 MiB. RLS de objetos vinculada al registro autorizado; objetos pendientes solo legibles por su autor, listos por miembros activos con perfil. Guardas restrictivas protegen este bucket incluso ante policies permisivas ajenas.
- Trigger invoker serializa el límite de reservas por trabajo y permite finalizar solo si Storage confirma tamaño y MIME coincidentes. No delega privilegios del schema Auth ni usa un rol con bypass RLS.
- La app verifica huella de los bytes locales antes de reintentar; **el servidor no calcula SHA-256 ni inspecciona codecs/duración/resolución**. Esos metadatos los valida el cliente; no constituyen un servicio antivirus o certificación forense.
- Vista mediante URL firmada de 60 segundos, obtenida bajo sesión vigente. Un enlace ya firmado puede seguir funcionando hasta caducar tras revocar acceso; no almacenarlo en BD, logs o mensajes al cliente.
- Carga estándar con reintento completo, no reanudación por segmentos/TUS ni proceso en segundo plano. Timeout de 60 segundos representa resultado incierto; la transferencia puede seguir y se recupera con la misma ruta. Para conexiones lentas y videos mayores a 6 MB, evaluar TUS antes del piloto.

## Integración y alcance

- Detalle → `JobMediaPanel`, `MediaPreview` reutilizable; adaptador Supabase y runtime de archivos separados de la UI. Lectura independiente: SQL14 ausente no rompe recepción, servicios, pagos ni listado.
- El adjunto pertenece al **trabajo**. La foto principal del vehículo referencia una foto lista de cualquiera de sus visitas; elegir o quitar portada no mueve ni elimina archivos. Adjuntos antes de guardar recepción siguen fuera de este recorrido.
- No envío a WhatsApp, enlaces públicos, eliminación remota, tareas automáticas de limpieza, cuotas SaaS ni análisis con IA. El espacio consumido cuenta en el plan de Storage; no prometer costo cero.

## Verificación

1. Preparar foto grande y video horizontal/vertical con audio; revisar resolución, peso, orientación y sonido finales en Android.
2. Rechazar video largo, formato no compatible, tamaño excedido y archivo sin duración conocida.
3. Interrumpir preparación/carga; volver al mismo trabajo y reintentar. Un ID, un objeto, un registro listo; nunca duplicar.
4. Operador carga; propietario ve después de finalizar. Otro taller/anónimo/revocado no obtiene bytes. No reemplazar ni borrar objetos.
5. Comparar los metadatos reales devueltos por Storage con la confirmación SQL antes de afirmar el recorrido verificado.

Fuentes técnicas: [compresor](https://github.com/numandev1/react-native-compressor), [Expo ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/), [Storage y RLS](https://supabase.com/docs/guides/storage/security/access-control), [cargas estándar/TUS](https://supabase.com/docs/guides/storage/uploads/standard-uploads).

## Foto principal del vehículo — SQL20

Desde la ficha del cliente, cada auto muestra su foto principal. **Elegir foto guardada** ofrece fotos listas de los trabajos de ese vehículo, paginadas de20 en20, con vista previa y confirmación. No incluye videos, cargas pendientes, fotos de otros vehículos o talleres. Si no hay fotos, abrir un trabajo del vehículo, agregar/tomar foto en Fotos y videos y volver a elegirla. El detalle permite regresar directamente a la ficha del cliente.

La foto principal es actual y se reutiliza en Inicio, Trabajos e Historial; los adjuntos históricos del trabajo permanecen intactos. **Quitar foto principal** requiere confirmación y solo borra la selección, no la evidencia. Cliente/vehículo/servicios/pagos no cambian de versión por este ajuste.

Una intención local vacía, ilegible o de otro negocio o equipo no se sustituye ni se elimina automáticamente, aunque coincida la clave de operación. La coordinación local no garantiza exclusión entre procesos independientes.

La selección y consulta de foto principal comprueban la identidad antes y después del transporte. Si cambia durante una escritura, su respuesta no se confirma en pantalla y se conserva la intención local: el resultado remoto puede ser incierto.

Si la preparación local de la selección falla, se intenta recuperar la intención guardada; si no puede leerse, se conserva el intento en memoria. No se envía la selección hasta que la preparación se confirme.

Al terminar una selección en web, el foco se dirige al error o resultado solo si la persona no se movió ya a otro control y permanece en la ruta.

`private.vehicle_covers` conserva negocio/vehículo, ID del adjunto, versión y responsable/fecha. `write_vehicle_cover` controla membresía, relación trabajo–auto, estado ready/tipo photo, versión, recibo idempotente y auditoría atómicos. `read_vehicle_covers` resuelve hasta50 vehículos distintos por consulta; `read_vehicle_photos` consulta opciones paginadas mediante relación del trabajo. Sin acceso directo a las tablas privadas ni cambios de Auth/Storage. Un resultado incierto conserva la intención local por persona/taller/auto; reintentar no crea otro adjunto ni otra operación efectiva.

La app guarda IDs, **nunca URLs firmadas**. Para mostrar imagen usa el servicio privado existente que revalida acceso y firma por60 segundos. Cargar o regresar a primer plano obtiene una nueva URL; un fallo permite reintentar. Las URLs ya emitidas pueden durar hasta su vencimiento aunque se revoque acceso. No se convierten en enlaces para enviar al cliente ni se guardan en registros/evidencia. Metadata resuelta por lote; bytes cargados por imágenes visibles de la lista.

## Compartir evidencia seleccionada

Desde **Mensaje al cliente**, solo medios listos del mismo trabajo pueden prepararse como archivo. Descarga autenticada y revalidación de acceso/metadata/hash/tamaño/MIME antes de exportar; no se comparten URLs firmadas ni se copian captions internos al texto. Preparación y selector son acciones separadas; texto/archivo se envían manualmente aparte. Límites, cache, resultados observables y PNG están en [Comunicación](customer-communication-contract.md#archivo-e-imagen-de-resumen). Una copia ya entregada a otra app no se puede revocar.
