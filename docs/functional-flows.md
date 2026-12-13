# Flujos funcionales V1 — del ingreso a la garantía

**Documento:** procesos operativos V1. Implementación y evidencia en el [plan técnico](implementation-plan.md).  
**Fecha:** 2026-10-05.  
**Fuente funcional:** [Alcance V1](product-scope.md), revisión v0.8.  
**Verificación futura:** [Escenarios de aceptación](acceptance-scenarios.md).

Este documento explica cómo realiza el operador las tareas. No fija componentes visuales, tablas, endpoints, proveedor de IA o infraestructura. Las reglas y la matriz de estados pertenecen al alcance; si una cambia, se actualiza primero su fuente y después el recorrido y sus escenarios.

## Registro y personalización por giro

Crear cuenta de propietario → confirmar correo → iniciar sesión → configurar persona, negocio, giro y zona horaria → entrar al negocio. Cambiar el giro desde Ajustes requiere propietario activo y no convierte las fichas previas. Detalles y recuperación: [contrato de reparación](repair-business-contract.md). En los flujos siguientes, vehículo se extiende a dispositivo, equipo o artículo conservando el tipo de cada ficha.

## Ruta rápida de revisión

1. Leer FL-01, FL-05, FL-06 y FL-07 para revisar el recorrido principal.
2. Leer FL-03 y FL-08 para piezas, comprobantes y garantías.
3. Revisar fallos de guardado, reintentos y privacidad en todos los recorridos.
4. Contrastar tres casos del taller mediante la [guía del piloto](pilot-validation.md).

### Vista general

```text
Cliente + vehículo + motivo
          ↓
Trabajo guardado → servicios / materiales / pagos / seguimiento
          ↓                              ↕
        Avance ←→ mensaje revisado al cliente
          ↓
      Terminado → aviso final preparado, todavía sin entrega
          ↓
Entrega efectiva → inicio de garantía de mano de obra
          ↓
Antecedentes → revisión de garantía → intervención relacionada, si corresponde

Compra de pieza → inicio de garantía de tienda (independiente del avance)
```

Las flechas muestran el recorrido habitual, no sustituyen la matriz de transiciones del alcance ni autorizan saltos de estado.

### Actores y condiciones comunes

- **Operador:** entra con acceso a su negocio y revisa las acciones que registra.
- **Sistema:** guarda datos, confirma efectos y prepara pendientes por reglas acordadas.
- **Cliente:** recibe lo seleccionado para compartir; no necesita instalar una app.

Si no existe acceso autorizado, no se muestran registros internos. Una captura sin confirmación sigue siendo pendiente; si una operación pudo guardarse pero se perdió la respuesta, se comprueba su resultado antes de repetirla como una nueva. Los archivos pueden recuperarse por separado de un trabajo ya guardado. No se implementa aquí sincronización offline.

## FL-01. Recibir un trabajo

**Origen:** secciones 3 y 4 del alcance. **Actor:** operador. **Resultado:** trabajo localizable con motivo y vehículo; sin exigir diagnóstico ni anticipo.

1. Entrar a «Nuevo trabajo».
2. Buscar un cliente por nombre/teléfono y reconocerlo; o abrir la sección de cliente nuevo y capturar nombre, con los demás datos opcionales.
3. Al seleccionar un cliente guardado, mostrar sus vehículos en una lista sin buscador y proponer el último utilizado (o el primero registrado si ninguno tiene antecedentes). Cambiarlo por otro de ese cliente o crear una ficha nueva asociada a él, con descripción reconocible y foto si está disponible. Para un cliente nuevo, capturar también un vehículo nuevo. Cambiar de cliente retira el vehículo anterior; recuperar un borrador respeta su selección.
4. Escribir «Motivo de ingreso / problema reportado». No sustituirlo con la descripción de un servicio.
5. Añadir servicios conocidos y detalles opcionales; también se puede continuar sin ellos.
6. Revisar y guardar cliente/vehículo nuevos y trabajo de manera consistente. Confirmar el resultado y abrir su detalle.

**Variantes y recuperación:** sin teléfono se registra el trabajo; sin foto se usa identificación textual. Si falta la captura mínima, señalar el campo sin descartar el resto. Si falla el guardado, conservar datos; un doble toque o reintento de la misma operación no crea duplicados. Si solo falla la foto, conservar el trabajo confirmado y mostrar la carga pendiente.

Si una edición de recepción no se confirma en el almacenamiento local y la pantalla se desmonta, la misma instancia de la app conserva una copia temporal por cuenta y negocio. Al volver, si difiere del borrador recuperado, se muestra para copiarla sin aplicarla ni sobrescribir el borrador; hay que resolverla antes de seguir editando. Es solo un respaldo en memoria: puede perderse al cerrar o reiniciar la app y no sustituye el guardado local ni la recuperación de una operación pendiente.

## FL-02. Añadir o modificar servicios

### Diagnóstico del trabajo

El diagnóstico se captura en el detalle, separado del motivo que reportó el cliente. Es opcional y no impide recibir el vehículo o agregar servicios. La captura se conserva en el dispositivo; al guardar, el historial registra la modificación y su autor. Corregir un diagnóstico ya registrado requiere indicar el motivo. Si otra persona modificó el trabajo, se conserva la captura para revisar sin sobrescribirla. Entregados y cancelados mantienen el diagnóstico para consulta.

**Origen:** sección 4. **Resultado:** servicios particulares del trabajo, separados del catálogo.

1. Abrir servicios en el detalle y elegir una plantilla o describir un servicio nuevo.
2. Mostrar nombre y precio al capturar; copiar la descripción y condiciones de la plantilla sin exigir revisarlas. La descripción de qué incluye el servicio se administra en Catálogo. Abrir las condiciones de garantía solo si se necesitan ajustes.
3. Ajustar esos valores para este trabajo; pueden coexistir varios servicios con garantías diferentes.
4. Guardar y volver al resumen. El motivo original permanece.
5. Si interesa reutilizar un servicio nuevo, usar una acción explícita para guardarlo como plantilla, sin trasladar datos personales o notas particulares.

**Variantes:** una plantilla sin garantía no inventa duración. Una modificación del trabajo no cambia catálogo, ni una modificación del catálogo actualiza trabajos anteriores. Los cambios de precio ya acordado siguen la revisión/motivo indicados en el alcance.

## FL-03. Registrar materiales, compras y tiendas

**Origen:** secciones 4 y 5. **Resultado:** piezas concretas con procedencia, comprobantes y garantía de compra, sin inventario.

1. Abrir «Materiales e insumos» y añadir una pieza desde catálogo o mediante descripción.
2. Registrar cantidad/unidad y su situación: pendiente, conseguida o utilizada. Un estado no demuestra por sí solo una compra o instalación.
3. Al contar con la información, seleccionar/registrar la tienda, fecha de compra, importes, comprobante y referencia/serie cuando corresponda.
4. Copiar las condiciones de catálogo únicamente cuando correspondan a esa tienda/adquisición; revisar duración y cobertura concretas.
5. Guardar el detalle. La garantía de tienda toma la fecha de compra; marcar pendiente cualquier información desconocida.
6. Actualizar el uso/instalación cuando ocurra, sin mover la fecha de compra ni la garantía a la entrega del vehículo.

**Variantes:** dos piezas de nombre igual pueden tener distinta serie, tienda o garantía. Un material incluido en un servicio se identifica para no cobrarlo dos veces. El registro de una herramienta del taller puede conservar compra/garantía sin trabajo de cliente; no se agrega como cargo o pieza instalada. Si falla el comprobante, se recupera su carga sin repetir la compra registrada. Guardar un artículo en catálogo no registra una adquisición.

## FL-04. Registrar pagos y revisar saldo

**Origen:** sección 5. **Resultado:** movimientos trazables y saldo independiente del estado operativo.

1. Revisar qué importe está estimado y cuál está acordado, junto con materiales incluidos o cobrables.
2. Si hubo anticipo o pago, registrar importe, fecha y datos del movimiento; si no, continuar sin crear uno.
3. Guardar el movimiento y consultar el saldo derivado de los datos confirmados.
4. Para corregir o registrar una devolución, identificar el movimiento relacionado y conservar motivo y antecedentes.

**Variantes:** sin total acordado suficiente se muestra saldo sin determinar. Un sobrepago se muestra como saldo a favor. Una devolución registrada no ejecuta transferencias. La representación exacta de correcciones y redondeos se cierra antes de implementar; ver pendientes en escenarios. Cancelar o entregar no genera pagos automáticamente.

## FL-05. Actualizar avance, detención o cancelación

**Origen:** sección 6 y matriz de estados de la fuente. **Resultado:** avance e historial comprobables.

1. Desde Inicio abrir una prioridad, o encontrar el trabajo en Trabajos por cliente/vehículo y filtros.
2. Consultar servicios, piezas y pendientes. En la cabecera, agregar/cambiar la entrega estimada manual cuando ya se pueda valorar el trabajo completo; puede quedar sin fecha. Añadir nota solo si sirve.
3. Elegir una transición disponible. Para detener/cancelar, registrar motivo; para reabrir, confirmar la acción y su motivo según la matriz.
4. Guardar y comprobar estado, fecha, responsable y antecedentes. Cambiar la estimación no cambia el estado, ni entrega el vehículo, ni inicia garantía.
5. Al terminar, preparar el aviso final según FL-06; esto no registra entrega ni inicia garantía de mano de obra.

**Variantes:** transición no admitida o motivo faltante conserva el estado anterior. Repetir el mismo estado no agrega un cambio nuevo. Si falla la preparación del aviso, permanece la terminación guardada. Reabrir no reenvía mensajes anteriores ni reinicia coberturas. Una cancelación conserva pagos y piezas compradas.

## FL-06. Preparar mensaje al cliente

**Origen:** sección 7. **Resultado:** contenido revisado y una acción de compartir con límites explícitos.

1. Desde cualquier estado, elegir «Mensaje al cliente». En terminación también puede existir un borrador generado por el evento.
2. Elegir texto propio o una plantilla de recepción, avance, detención o terminación; opcionalmente solicitar mejora de redacción a IA.
3. Revisar destinatario, texto y datos usados. Seleccionar expresamente foto, imagen de resumen o enlace limitado cuando corresponda.
4. Vista previa y edición antes de compartir. No incluir automáticamente comprobantes internos, costos o notas.
5. Usar la ruta de compartir validada para texto/archivo. El operador completa el envío en WhatsApp; puede cancelar u omitirlo.
6. Conservar el contenido preparado y solo los resultados observables en el historial del trabajo. Una preparación se registra antes de un segundo clic para abrir/compartir. Si el registro o resultado queda pendiente, reintentar solo ese registro con la misma clave/ID; recuperar una preparación sin resultado nunca vuelve a abrir WhatsApp. Un intento manual nuevo no se confunde con reintentar el mismo intento.

**Variantes:** sin destinatario, señalarlo y permitir trabajar. Si falla la generación de imagen o IA, ofrecer texto manual. Cancelar o regresar de WhatsApp no prueba envío/entrega/lectura. La compatibilidad de imagen y texto se verifica en la app React Native sobre Android; no se presume adjuntar un archivo mediante un enlace de texto.

## FL-07. Entregar y consultar garantías

**Origen:** secciones 4 y 6. **Resultado:** entrega efectiva registrada y coberturas con fechas independientes.

1. Desde un trabajo listo para entregar, revisar condiciones de cada servicio y sus valores particulares.
2. Confirmar la entrega efectiva con su fecha; no utilizar una fecha prevista como confirmación.
3. Guardar la entrega y relacionarla con el inicio de las garantías de mano de obra registradas.
4. Consultar las garantías de tienda desde cada pieza: mantienen su compra como inicio.
5. En Detalle → Garantías → Consultar garantías del trabajo, filtrar mano de obra o piezas. Ver inicio, duración, fecha límite calculada y condiciones; los datos pendientes se indican sin inventar vencimiento. Dentro del plazo no significa que una reclamación esté cubierta. [Consulta y reglas](job-items-contract.md#consulta-de-garantías-y-fechas).

**Variantes:** sin duración se conserva la entrega y el inicio, pero no se inventa vencimiento. Repetir una confirmación no reinicia cobertura. La corrección de fecha mantiene autor/motivo e historial. La entrega registrada por error no se corrige como una nueva atención: el diseño de ese caso especial permanece identificado en los escenarios.

## FL-08. Atender un regreso por garantía

**Origen:** sección 4. **Resultado:** revisión/intervención vinculada sin perder el antecedente.

1. Localizar cliente/vehículo y abrir el trabajo original; distinguir servicio y pieza que se revisan.
2. Consultar condiciones, fechas, comprobantes y lecturas de uso disponibles.
3. Registrar problema reportado y evidencia en una revisión vinculada al concepto reclamado.
4. Registrar como Recibida, pasar a En revisión y cerrar como Resuelta o No cubierta con evaluación y motivo. El operador recibe/revisa; el propietario confirma el cierre.
5. Si hay nueva intervención, registrarla relacionada al antecedente, con sus propios materiales/importes y pagos cuando existan.
6. Si se sustituye una pieza, enlazar la nueva con sus condiciones de compra, conservando la anterior y otras coberturas.

**Variantes:** datos ausentes o condiciones de uso no permiten que IA decida cobertura. No se presupone intervención gratuita, devolución o aprobación de tienda. El regreso habitual no reabre ni reemplaza el trabajo entregado original.

Campos, estados y recuperación: [contrato de reclamaciones](warranty-claims-contract.md). La evidencia de cada parte del recorrido se conserva en el plan, separada de esta especificación.

## FL-09. Consultar y atender avisos internos

**Origen:** sección 7. **Resultado:** pendiente útil y trazable, independiente de comunicaciones externas.

1. Una regla acordada evalúa su origen y persiste un aviso cuando corresponda, sin exigir la app abierta.
2. Al abrir la bandeja, consultar motivo, fecha y referencia al trabajo/revisión.
3. Leerlo y abrir el origen; realizar la acción real para atenderlo.
4. Si se resuelve/cancela el origen o cambia su fecha, actualizar/retirar el aviso que dejó de aplicar, conservando trazabilidad.

**Variantes:** lectura no resuelve el trabajo ni una pieza. Una condición persistente o reintento no crea una pila de duplicados. Frecuencia, anticipación y nuevo disparo se fijan en el diseño; no son horarios laborales ni push de Android. Los fallos de ejecución deben quedar visibles para recuperación, no como avisos atendidos.

## FL-10. Mantener catálogos y ajustes

**Origen:** secciones 4, 5 y 9. **Resultado:** valores futuros reutilizables, sin reescribir antecedentes.

1. Editar una plantilla de servicio, artículo/tienda o mensaje dentro del negocio autorizado.
2. Revisar garantía de mano de obra o condiciones de la tienda aplicable, según corresponda; la vista previa de mensajes muestra únicamente el contenido seleccionado para compartir.
3. Guardar y comprobar que se ofrece para futuras selecciones, no que se cambian operaciones ya registradas.
4. Si deja de utilizarse una ficha, archivarla conservando referencias históricas.

**Variantes:** no se agregan horas de atención, estados arbitrarios, permisos de terceros ni una compra al crear catálogo. Se puede seguir consultando el antecedente de una plantilla/tienda archivada.

## FL-11. Organizar texto con IA opcional

**Origen:** sección 8. **Resultado:** borrador revisable; nunca guardado automático de una interpretación.

1. Introducir una nota y solicitar explícitamente organizar texto.
2. Mantener el original interno y presentar sugerencias con datos pendientes señalados.
3. Revisar/corregir antes de confirmar campos del formulario.
4. Guardar por FL-01 o el recorrido correspondiente; no omitir sus validaciones.

**Variantes:** si falla o se alcanza un límite, mantener nota/formulario y ruta manual. No mandar secretos o contenido interno innecesario al proveedor. Redacción de mensajes por IA utiliza FL-06, no inicia otro flujo automático ni diagnostica/cambia garantías.

## FL-12. Resguardar y recuperar antecedentes

**Origen:** sección 9. **Resultado:** datos consultables y recuperables sin exposición ni pérdida silenciosa.

1. Mantener acceso identificado, cierre de sesión y recuperación mediante el mecanismo por diseñar.
2. Ante fallo de adjunto o conflicto de edición, preservar el trabajo/captura y resolver la operación pendiente, sin declarar éxito no confirmado.
3. Exportar únicamente datos autorizados y definir el resguardo de archivos junto a registros.
4. Verificar restauración de registros y archivos, comprobando vínculos, fotografías y comprobantes.

**Variantes:** probar intento de acceso de otro negocio también fuera de la pantalla, incluyendo archivos y automatizaciones. Una actualización concurrente no sobreescribe silenciosamente otra. Un listado exportado sin archivos no acredita restauración. Proveedor, formato, límites y eliminación autorizada siguen siendo decisiones de diseño.

## Implementación y verificación

- Aplicar las reglas de estado del alcance y los casos identificados en [escenarios](acceptance-scenarios.md).
- Comprobar recepción, reconocimiento del vehículo y consulta con registros persistidos y sesiones autorizadas, según [verificación de BD](database-validation.md).
- Respetar el [mapa de pantallas](mobile-navigation.md) y los contratos de datos/acceso.
- Registrar componentes y verificaciones en el plan técnico; este manual conserva la operación del negocio.

### Servicios conocidos al recibir

En FL-01, después del motivo y antes de guardar, el operador puede agregar varios servicios solicitados sin completar insumos. Elegir catálogo copia datos editables; captura libre no crea una plantilla. Nombre obligatorio por fila, precio opcional; quitar fila antes de guardar no borra catálogos. Guardar trabajo confirma recepción y solicitudes juntas. El detalle las muestra separadas de los servicios realizados; recibir nunca equivale a haber terminado el servicio.

### Actualizar el servicio sin duplicarlo

En el detalle, elegir el servicio existente y editar su nombre y precio; abrir «Agregar nota» o «Editar nota» y las condiciones de garantía solo si hacen falta. Para sustituirlo, abrir «Cambiar por uno del catálogo», elegir y confirmar la copia de nombre, descripción, precio y garantía; la nota y el estado se conservan. Revisar o ajustar antes de guardar. «Dejar como personalizado» conserva los valores y quita el vínculo. La plantilla original no cambia. Guardar cambios mantiene estado; guardar y marcar realizado solicita confirmación. Historial conserva quién/fecha/cambio; el servicio sale del grupo solicitado y aparece en realizados sin otro cargo o registro. Si otra persona modificó la ficha, revisar versión actual antes de editar de nuevo. Una respuesta incierta conserva borrador y reintento; realizar todavía no entrega vehículo.

## Captura progresiva

- En recepción y servicios, mostrar primero los datos necesarios para registrar el trabajo. No pedir la descripción extensa del catálogo en cada operación.
- «Agregar nota» muestra el campo opcional; con contenido, «Editar nota». Ocultarlo conserva lo escrito y el borrador. Un error de validación mantiene visible la nota para corregirla.
- En insumos, separar compra/detalles y garantía de nombre, cantidad, unidad, origen, estado y precio.
- En detalle, mostrar nombre, importe y estado; «Más información» permite consultar descripción, compra, notas y garantía sin saturar cada línea.

## FL-13 — Fotos y videos

**Ubicación:** detalle de un trabajo registrado → Fotos y videos.

1. Elegir foto/video de la galería o capturarlo en el celular; la cámara explica su uso antes de pedir permiso.
2. Preparar el archivo, revisar su vista previa y elegir categoría: identificación, recepción o avance. Descripción opcional; video en 1080p o «Ahorrar datos».
3. Pulsar **Guardar en el trabajo**. Mostrar progreso de preparación y estado de carga; la reserva pendiente no se presenta como guardada.
4. Si hay interrupción, regresar al mismo trabajo y **Reintentar la misma carga**. Conservar archivo/datos; no iniciar otro adjunto para sustituir un resultado incierto.
5. Abrir **Ver foto/video** después de confirmar. Solo el taller autorizado lo ve; no se envía al cliente automáticamente.

Antes de iniciar la carga se puede descartar la captura local con confirmación. Límites, diferencias web/celular y permisos: [contrato de archivos](job-media-contract.md).

## Actualizar un insumo sin duplicarlo

**Ubicación:** detalle del trabajo → Editar insumo registrado.

1. Elegir la refacción o material existente. Revisar nombre, cantidad, unidad, precio al cliente, quién lo proporciona y estado.
2. Abrir Compra y detalles para costo interno, tienda, fecha o descripción. Abrir Garantía de la tienda para duración, cobertura y exclusiones; la garantía empieza en la compra. Nota opcional bajo Agregar/Editar nota.
3. Guardar cambios. Se conserva el mismo insumo; el historial registra el cambio y el importe se recalcula sin alterar pagos ya registrados.
4. Si falta conexión o confirmación, reintentar los mismos datos. Si otra persona cambió el insumo, revisar sus datos actuales antes de guardar de nuevo. Descartar edición elimina solo el borrador, no la refacción registrada.

Pendiente, Conseguido y Utilizado son estados manuales del insumo, independientes del estado del trabajo. Corregirlos no registra una compra, consumo de inventario ni un pago. Un trabajo entregado/cancelado no permite una edición nueva. [Reglas y recuperación](job-items-contract.md#editar-un-insumo-registrado).

## Administrar servicios reutilizables

Inicio o Trabajos → **Catálogo de servicios**. Buscar por nombre y elegir Activos/Archivados.

- **Nuevo servicio:** nombre obligatorio; precio, descripción y garantía predeterminada opcionales. Guardar crea la plantilla, no un servicio realizado ni un cargo.
- **Editar:** modificar ficha y guardar. Las próximas selecciones copiarán esos valores; trabajos anteriores conservan su información.
- **Archivar:** confirmar que dejará de ofrecerse para nuevos trabajos. No elimina la ficha ni los servicios anteriores. **Reactivar** vuelve a ofrecerla con confirmación.
- **Recuperar:** volver conserva borrador; una respuesta incierta solo permite reintentar los mismos datos. Conflicto de edición exige revisar datos actuales; descartar solo elimina la captura local.

El propietario administra; el operador consulta y utiliza servicios activos en el trabajo. No configura precios para toda una industria, inventario o vigencias comerciales automáticas. [Contrato](job-items-contract.md#administración-del-catálogo-de-servicios).

### Reutilizar tiendas y refacciones — FL-03

```mermaid
flowchart TD
  A[Propietario: Tiendas o Refacciones] --> B[Crear o editar ficha]
  B --> C[Guardar ficha independiente del trabajo]
  D[Operador: Detalle / Agregar insumo] --> E{¿Usar catálogo?}
  E -->|No| F[Captura manual]
  E -->|Sí| G[Elegir refacción activa]
  G --> H[Confirmar copia al borrador]
  H --> I[Ajustar compra, cantidad y precio]
  F --> I
  I --> J[Guardar insumo del trabajo]
  C -. Consulta opcional .-> G
  K[Editar o archivar catálogo] --> L[Conservar copias de trabajos anteriores]
```

Elegir una refacción no guarda el trabajo: copia valores para revisarlos antes de **Guardar concepto**. Nota, fecha de compra, cantidad, origen y estado se conservan. Tienda predeterminada archivada no se copia; puede elegirse otra o capturarse manualmente. Una consulta fallida no borra el borrador ni exige crear una ficha. [Contrato](job-items-contract.md#catálogos-de-tiendas-y-refacciones) concentra límites, permisos y reintentos.

## Consultar y corregir fichas de clientes y vehículos

1. Desde Inicio o Trabajos, abrir **Clientes y vehículos** y localizar al cliente por nombre o teléfono.
2. Abrir ficha para consultar contacto y vehículos asociados; los vehículos se muestran directamente, sin buscador.
3. Elegir **Editar cliente** o **Editar vehículo**, corregir datos y guardar. Nota interna se despliega solo al necesitarla.
4. Consultar **Todos los trabajos del cliente** o **Trabajos de este vehículo**; abrir cualquier antecedente y sus servicios, pagos y garantías.

Al volver del editor se conserva la captura local. Si no se confirma el guardado, reintentar los mismos datos; un conflicto de versión requiere consultar la ficha actual, sin sobrescribir automáticamente. No transferir relaciones ni modificar el trabajo original al corregir la ficha.

### Foto reconocible del vehículo

Abrir ficha de cliente → vehículo → Elegir foto guardada → revisar una foto lista de sus trabajos → Usar como foto principal. Si falta archivo, abrir un trabajo y agregar/tomar foto desde Fotos y videos; después volver a la ficha. Quitar portada no elimina la evidencia original. Ante guardado incierto, reintentar la selección pendiente sin cambiar sus datos.

### Preparar mensaje y resumen textual

En el detalle del trabajo, **Mensaje al cliente** abre destinatario, plantillas de recepción/avance/detención/terminación y texto editable. El resumen es opcional y se revisa en la misma vista previa. El borrador conserva destinatario/texto y el último contenido preparado antes de salir de la app; aplicar otra plantilla pide confirmación.

Para México admite diez dígitos; para otros países, número con + y código de país. Abrir WhatsApp solo prepara contenido: el operador revisa y envía allí. No se presume envío, entrega o lectura al volver. Si el navegador no puede compartir, permite seleccionar/copiar la vista previa. Consultar el [contrato de comunicación](customer-communication-contract.md) para contenido permitido, conservación y límites.

### Ajustes de comunicación del taller

El propietario abre **Ajustes del taller**, captura contacto/firma y, si lo necesita, modifica las cuatro plantillas. Puede definir que los mensajes nuevos incluyan el resumen por defecto. Los operadores consultan estos datos pero no los modifican. Una plantilla vacía utiliza el texto inicial; variables cliente/vehículo/taller se sustituyen como texto. Guardar no reemplaza mensajes redactados ni antecedentes. Los valores particulares de garantías siguen en cada catálogo/concepto.

### Presupuestar antes de realizar

1. Abrir Detalle → **Presupuesto y autorización**; agregar servicios por realizar si no se capturaron en recepción.
2. Preparar presupuesto, seleccionar conceptos pendientes con precio y guardar la versión.
3. Revisar el texto para el cliente; comunicarlo por el medio habitual. Mostrar texto no acredita envío.
4. El propietario registra la respuesta recibida y el medio. Si solicita cambios, corregir los conceptos y crear otra versión pendiente.
5. Registrar la ejecución, insumos utilizados y pagos en sus secciones; la aceptación no los registra automáticamente.

El borrador de servicios y la intención pendiente se conservan en el dispositivo. Historial, permisos y diferencias de conceptos en el [contrato de presupuestos](job-estimates-contract.md).

### Resumen y copia privada

Desde Inicio abrir **Resumen y copia de registros** para consultar fechas, saldos definidos, precios pendientes, reclamaciones y presupuestos. El propietario puede guardar una copia JSON después de revisar el aviso de privacidad. Conservarla en un lugar privado; no enviarla al cliente ni confundirla con el [respaldo de infraestructura](backup-recovery.md).

### Documentos, reportes y seguimiento del cliente

- Detalle → **Documentos para el cliente**: PDF de recepción; después de entrega efectiva, PDF de entrega. Presupuesto → versión → **PDF de esta versión**. Revisar antes de compartir; no son facturas ni firmas. [Contenido y recuperación](customer-documents-contract.md).
- Inicio → **Reportes por periodo**, solo propietario: fechas, Consultar y opcional PDF privado. Los valores distinguen pagos netos, saldo actual de los trabajos recibidos y terminaciones registradas; no son ganancias.
- Detalle → **Seguimiento privado del cliente**, solo propietario: revisar equipo, confirmar acceso temporal y copiar el enlace al cliente correcto. **Revocar todos los enlaces** retira la consulta sin cambiar el trabajo. El cliente puede Actualizar estado/fecha/presupuesto, no editar ni pagar. [Privacidad, vencimiento y recuperación](customer-tracking-contract.md).

### Compartir evidencia e imagen del mensaje

En **Mensaje al cliente → Agregar archivo o imagen del resumen**, elegir una foto/video listo o imagen de la vista previa; revisar y pulsar **Preparar archivo**. Después **Compartir archivo preparado** abre el selector o solicita descarga si el navegador no soporta archivos. Preparar no envía. Texto y archivo se comparten aparte, con destinatario elegido por el operador en la aplicación receptora. Las páginas de una imagen extensa se revisan/comparten por separado, sin recortar conceptos. Un fallo conserva mensaje y selección, sin publicar enlaces privados.
