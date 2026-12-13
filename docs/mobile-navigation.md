# Pantallas y navegación móvil V1

**Documento:** organización de pantallas y navegación del producto. Implementación y evidencia en el [plan técnico](implementation-plan.md).
**Fecha:** 2026-10-08.  
**Plataforma:** React Native + Expo + TypeScript + React Native Paper, Android y navegador.  
**Administración desde PC:** la misma aplicación, no un portal global independiente.
**Fuente funcional:** [Alcance V1](product-scope.md). **Recorridos:** [Flujos](functional-flows.md). **Verificación:** [Escenarios](acceptance-scenarios.md).

Usar componentes existentes y un tema coherente. Este documento define dónde encuentra el operador cada tarea; las reglas funcionales pertenecen al alcance y los datos/permisos a sus contratos.

## Composición actual de Inicio y detalle

- **Inicio:** identidad/rol y botón Menú; Nuevo trabajo; listado completo/avisos; contadores por estado y prioridades; Resumen y reportes colapsado al final. Reportes no desplaza las tareas operativas.
- **Menú del negocio**, compartido con Trabajos: Clientes y catálogos / Administración / Mi acceso. Conserva disponibilidad por rol y configuración. Diálogo con contenido desplazable y cierre visible; no es una ruta nueva llamada Más.
- **Trabajos:** título/filtro/página, Nuevo trabajo, búsqueda y filtros actuales, tarjetas con estado, referencia breve, equipo, cliente, motivo y fecha. No muestra saldos individuales inventados: el listado actual no incluye agregados financieros.
- **Detalle:** identidad/estado y resumen de cobros; Seguimiento siempre visible; mensaje/recordatorio; selector **Trabajo / Cobros / Archivos / Garantías / Ficha**. Trabajo contiene diagnóstico y conceptos; Cobros pagos y presupuesto; Archivos evidencias/documentos/enlace privado; Garantías plazos, reemplazos y reclamaciones; Ficha cliente/equipo/recepción/historial.
- Las secciones del detalle permanecen montadas: cambiar entre ellas conserva capturas locales. No cambia permisos, reglas de cierre, reintentos ni confirmaciones.
- Recepción mantiene tres pasos visuales básicos y opcionales progresivos. Un diagnóstico sin captura se consulta primero y se edita con una acción explícita; borrador recuperado se muestra para continuar. Trabajos cerrados sin captura se consultan sin inputs vacíos.
- Catálogos reutilizan cabecera, superficies y estados compartidos; sus formularios siguen específicos. Clientes mantiene sus fichas y los vehículos sin buscador.
- Formularios de fichas, servicios, insumos, pagos y fechas usan etiquetas/ayudas compartidas y filas adaptativas. Errores conocidos aparecen junto al campo; apartados opcionales con error se abren sin perder captura. Las reglas de validación no cambian por el diseño.
- **Equipo:** invitación progresiva, integrantes agrupados e historial de invitaciones colapsado; no envía invitaciones automáticamente. **Mis locales:** creación progresiva y filas separadas de capacidad/vínculos/cierre; las confirmaciones y restricciones se conservan.
- **Ajustes:** contacto/firma primero; plantillas de mensajes opcionales y agrupadas. **Suscripción:** tarjetas de plan/periodo y resumen del importe consultado, con simulación indicada; no confundir elección visual con activación.
- Ocultar y volver a mostrar **Presupuesto y autorización** mantiene su consulta/captura inicializada durante la sesión. No agrega persistencia ni evita las confirmaciones propias de ese flujo.

Cobertura y límites: [evidencia de diseño](../.atl/design-screens-20261008/RESULTADOS.md). Los mapas siguientes conservan las responsabilidades funcionales; no todos sus nombres representan rutas independientes.

## Registro y ajustes por giro

El formulario inicial agrupa 27 giros y permite buscar uno. En Ajustes del negocio, el propietario puede cambiar el giro. Clientes y equipos contiene las fichas; Nuevo trabajo propone el tipo de bien según el giro y permite modificarlo antes de crear una ficha. [Contrato de reparación](repair-business-contract.md).

## 1. Navegación principal

**Inicio/Trabajos → Mis locales**, solo propietario: capacidad/vigencia, creación recuperable, vínculo explícito de un negocio de la misma empresa y cierre/reapertura confirmados de otros locales. Los locales cerrados se administran aquí; no aparecen como acceso operativo. Reabrir recupera únicamente al propietario, no a los trabajadores anteriores. **Equipo del negocio** muestra lugares de trabajadores y motivos de cupo/vencimiento. Las reglas viven en [el contrato de suscripciones](subscriptions-contract.md#13-mis-locales-y-cupos-del-equipo).

**Cambiar negocio o local** vuelve al selector de membresías activas y muestra el rol en cada destino. Un propietario puede operar en otro negocio por invitación sin heredar funciones de administración. Si la cuenta solo tiene accesos de trabajador, **Configurar mi negocio** permite iniciar su primer negocio propio.

**Inicio/Trabajos → Mi suscripción**, solo propietario: plan actual, vigencia, elección de plan/periodo, total provisional y confirmación recuperable. El recorrido inicial usa pago simulado, sin cargo ni renovación automática; Enterprise es cotizado y Gratuito no aparece como contratable. [Condiciones y alcance](subscriptions-contract.md#12-activación-provisional-y-recuperación).

**Detalle → Presupuesto y autorización** permite agregar servicios por realizar, congelar una versión y registrar la respuesta del cliente. **Inicio → Resumen y copia de registros** amplía prioridades con saldos, reclamaciones, presupuestos y fechas; la exportación privada corresponde únicamente al propietario. [Contrato](job-estimates-contract.md).

La entrada operativa es **Inicio**, un resumen de prioridades del taller, no un dashboard de métricas comerciales. Desde allí abrir **Trabajos** para consultar el listado completo. Clientes, Avisos y Más conservan sus responsabilidades sin forzar una barra con demasiados destinos.

La entrada pública es Bienvenida → Iniciar sesión con correo y contraseña. El nombre de usuario pertenece al perfil, no al identificador del acceso inicial. Bienvenida también ofrece Crear cuenta de propietario → confirmar correo → iniciar sesión → Configurar mi negocio. Los trabajadores entran por invitación; los planes no forman parte de este recorrido. [Contrato de acceso](access-and-onboarding.md).

Acceso agrupa los campos en una superficie y mantiene recuperación junto al inicio de sesión. Registro distingue cuenta personal de negocio y muestra confirmación pendiente, sin presumir entrega del correo. Recuperación muestra el paso actual: solicitar código, validarlo y crear contraseña; el resultado confirmado ofrece volver al acceso. Retorno de confirmación separa resultado y siguiente acción, con reintento cuando no se puede comprobar. Invitación conserva la cuenta personal separada de aceptar acceso al negocio.

Seguimiento del cliente prioriza negocio/equipo, estado y fecha estimada. La última versión de presupuesto muestra conceptos agrupados, cantidades e importes y su total, separado del total actual del trabajo. Aviso de privacidad, vencimiento, consulta manual y salida permanecen visibles; un enlace no disponible ofrece reintentar/contactar al negocio, no datos ni precio supuesto. [Contrato de seguimiento](customer-tracking-contract.md).

El selector aparece solo con varios talleres autorizados y no cambia la identidad. Cerrar sesión está disponible desde Trabajos, sin interrumpir una captura en curso. Contrato de [acceso y cuentas](access-and-onboarding.md).

```text
Bienvenida → Iniciar sesión
  └─ App del operador
       ├─ Inicio → prioridades y acceso al listado
       ├─ Trabajos
       │    ├─ Nuevo trabajo
       │    └─ Detalle del trabajo
       │         ├─ Servicios
       │         ├─ Materiales e insumos / compra
       │         ├─ Pagos
       │         ├─ Seguimiento / cambio de estado
       │         ├─ Mensaje al cliente
       │         ├─ Entrega
       │         └─ Garantías / revisión relacionada
       ├─ Clientes
       │    └─ Ficha → vehículos → ficha e historial del vehículo
       ├─ Avisos
       │    └─ Origen del pendiente
       └─ Más
            ├─ Catálogos → servicios / artículos / tiendas
            ├─ Compras de herramientas del taller
            ├─ Revisiones de garantía → antecedente
            └─ Ajustes / cuenta
```

«Nuevo trabajo» es una acción de Trabajos, no una pestaña. Los formularios largos son pantallas con regreso; los diálogos quedan para decisiones breves. No se anidan todas las opciones dentro de barras de pestañas.

## 2. Mapa de pantallas

Los IDs son identificadores documentales, no rutas o endpoints implementados.

| ID | Pantalla | Contenido y acción principal | Flujos |
| --- | --- | --- | --- |
| M-01 | Trabajos | Búsqueda por cliente/vehículo, filtros de estado y tarjetas con miniatura, descripción, motivo resumido y estado textual. «Nuevo trabajo» siempre visible. Entregados/cancelados consultables mediante filtros. | FL-01, FL-05 |
| M-02 | Nuevo trabajo | Cliente, vehículo y motivo primero; detalles opcionales progresivos. Guardar recepción y abrir detalle confirmado. | FL-01, FL-11 |
| M-03 | Detalle del trabajo | Cabecera con vehículo/foto, cliente, estado y motivo; resumen de próxima acción, pagos y pendientes. Accesos a las secciones operativas. | FL-02 a FL-08 |
| M-04 | Servicio del trabajo | Elegir plantilla o describir servicio; editar valores particulares, garantía y notas. Guardar como plantilla es una acción separada y explícita. | FL-02 |
| M-05 | Material / adquisición | Situación del material, cantidad, tienda, compra, comprobante y condiciones concretas. Costos internos separados de cobro al cliente. | FL-03 |
| M-06 | Pagos | Movimientos y saldo derivado; registrar anticipo/pago y consultar correcciones vinculadas. No mostrar botones que aparenten transferir dinero. | FL-04 |
| M-07 | Seguimiento | Historial, notas, próxima acción y cambios permitidos. Motivo requerido donde lo indica el alcance. | FL-05 |
| M-08 | Mensaje al cliente | Destinatario, plantilla/texto, adjuntos seleccionados y vista previa. IA opcional; compartir después de revisión. | FL-06 |
| M-09 | Entrega | Revisión de condiciones por servicio y fecha efectiva; confirmación explícita antes de registrar la entrega. | FL-07 |
| M-10 | Garantías y revisión | Separar mano de obra/piezas; consultar antecedentes, condiciones y datos pendientes. Revisión vinculada con evidencia, resolución e intervención relacionada cuando corresponda. | FL-07, FL-08 |
| M-11 | Clientes | Búsqueda, ficha y acceso a vehículos/historial. Crear cliente sin forzar un trabajo. | FL-01, FL-12 |
| M-12 | Vehículo | Descripción reconocible, foto, propietario/relación según diseño de datos e historial de trabajos. Acceso a trabajo y sus garantías. | FL-01, FL-08 |
| M-13 | Avisos | Motivo, referencia y fecha; abrir origen. Distinguir lectura de resolución y avisos internos de mensajes al cliente. | FL-09 |
| M-14 | Catálogos y tiendas | Listados y formularios reutilizables; archivar sin borrar antecedentes. Artículo/plantilla no equivale a compra o trabajo realizado. | FL-10 |
| M-15 | Compra de herramienta del taller | Adquisición, tienda, comprobante y garantía sin asociarla obligatoriamente a un trabajo ni cobrarla al cliente. No incluye inventario o préstamos. | FL-03 |
| M-16 | Ajustes / cuenta | Datos del negocio, valores futuros de mensajes y opciones de IA delimitadas por el alcance; acceso/cierre de sesión y recuperación por diseñar. Sin horarios de atención, constructor universal o estados arbitrarios. | FL-10, FL-12 |

Acceso no significa que proveedor o permisos estén resueltos. Enlaces para clientes, cuando se habiliten, requieren una vista limitada distinta de estas pantallas internas; el cliente no instala esta app.

## 3. Recepción rápida: M-02

### Siempre visible

1. **Cliente:** selector «Guardado / Nuevo». Guardado abre buscador; Nuevo muestra nombre y acceso a teléfono/domicilio/nota opcionales. No pedir datos ya disponibles de nuevo.
2. **Vehículo:** selección visual de ficha existente o creación dentro del mismo recorrido; descripción reconocible y foto opcional. No crear una ficha solo por cambiar la fotografía.
3. **Motivo de ingreso / problema reportado:** campo multilínea independiente del servicio y diagnóstico.
4. **Guardar recepción:** valida los mínimos del alcance, confirma el resultado y abre el trabajo creado.

### Opciones sin bloquear recepción

- «Añadir servicio conocido» abre selección/edición y puede omitirse.
- «Más detalles» agrupa notas y datos adicionales permitidos por el alcance.
- Materiales, pagos y condiciones particulares se completan desde el detalle; no obligar a llenar todo antes de recibir el vehículo.
- Si se ofrece un anticipo en este recorrido, distinguir recepción confirmada de pago pendiente y verificar consistencia/reintentos antes de habilitarlo.
- La asistencia de IA queda como acción secundaria opcional, no como requisito ni llamada automática al escribir.

No exigir diagnóstico, precio final, foto o anticipo. El diseño exacto de guardado, recuperación de captura y operaciones relacionadas pertenece a la arquitectura pendiente; no se promete sincronización offline completa.

## 4. Detalle y acciones: M-03

Resumen arriba; secciones reconocibles debajo: **Servicios**, **Materiales e insumos**, **Pagos**, **Seguimiento**, **Garantías** y **Mensajes**. Utilizar tarjetas/listas y expansión progresiva, no una tabla horizontal de escritorio ni seis pestañas pequeñas.

- Acciones frecuentes: «Añadir nota», «Cambiar estado» y «Mensaje al cliente».
- «Registrar entrega» aparece solo cuando corresponde a la matriz de estados; terminado y entregado no se confunden.
- En coberturas mostrar quién responde y el evento de inicio según la fuente; no un único vencimiento global del trabajo.
- Mostrar importes estimados/acordados y costos internos con etiquetas distintas. No presentar saldo calculado cuando falten datos suficientes.
- La vista previa de mensajes es una superficie separada: no captura toda la pantalla interna ni expone notas/costos/comprobantes automáticamente.
- Volver desde una sección conserva búsqueda, filtros y posición del listado cuando sea posible.

## 5. Uso de componentes existentes

Mapeo orientativo de Paper; el comportamiento final se verifica en el teléfono, no se considera resuelto por importar un componente.

| Necesidad | Componente |
| --- | --- |
| Cabecera y acciones | Appbar, Button, IconButton |
| Tarjeta de trabajo con foto | Card, texto y componente de imagen |
| Búsqueda y selección | Searchbar, List.Item, SegmentedButtons |
| Formularios | TextInput, HelperText, Switch, Checkbox |
| Estado y confirmaciones | Chip con texto, Dialog, Snackbar, ActivityIndicator |
| Secciones opcionales | List.Accordion |

Paper aporta presentación; no sustituye reglas, validación, navegación, cámara, persistencia ni automatizaciones. No elegir todavía nuevas dependencias para fechas, formularios o compartir sin una necesidad comprobada. Usar una sola biblioteca principal de UI, no mezclar Paper y Reusables para controles equivalentes.

El framework Expo no implica contratar servicios de compilación/distribución. Versiones compatibles, navegación concreta, desarrollo local y forma de instalación Android se fijan al preparar la base técnica.

Referencias primarias: [Paper: componentes y configuración](https://oss.callstack.com/react-native-paper/docs/guides/getting-started), [React Native: frameworks](https://reactnative.dev/docs/environment-setup).

## 6. Estados de interacción y verificación móvil

Toda pantalla afectada debe distinguir carga, vacío, error, datos confirmados y operación/carga de archivo pendiente. El botón de guardar no anuncia éxito antes de confirmación ni genera registros extra por doble toque.

Antes de usar datos reales:

- [ ] Recibir sin servicio, teléfono, foto o anticipo; recuperar datos tras un fallo.
- [ ] Probar teclado: teléfono/importe apropiado, campo multilínea y acción de guardar alcanzable.
- [ ] Usar etiquetas persistentes, mensajes de error junto al campo y estados con texto; no depender solo de color/iconos.
- [ ] Verificar texto ampliado, lectura asistida, áreas seguras y botones cómodos en el Android del operador.
- [ ] Denegar cámara/galería y continuar por identificación textual; recuperar carga fallida sin duplicar el trabajo.
- [ ] Revisar destinatario y contenido antes de compartir; probar texto e imagen por separado y en combinación. Volver de WhatsApp no confirma envío.
- [ ] Volver/cerrar con cambios sin guardar sin perder captura silenciosamente; diseñar retención segura sin prometer offline completo.
- [ ] Contrastar entrega, garantías y pagos con los escenarios existentes, no solo revisar apariencia.

Esta lista no acredita pruebas ejecutadas. Tipos/límites de archivo, privacidad, persistencia de captura, recuperación de acceso y política de correcciones mantienen sus pendientes en los escenarios.

## 7. Siguiente etapa

1. Verificar M-01 → M-02 → M-03 con registros persistidos del recorrido, sin producir mockups elaborados.
2. Revisar el [diseño Supabase](supabase-data-design.md) y cerrar el contrato físico/acceso del primer corte. Resolver los pendientes del recorrido afectado.
3. Seguir el [plan de construcción](implementation-plan.md) y preparar después una base local de Expo/Paper con versiones compatibles, sin cuentas o servicios pagos por costumbre.
4. Implementar primero recepción → listado → detalle y comprobar sus efectos; después completar servicios/materiales/pagos, seguimiento, mensajes, entrega/garantías y automatizaciones según sus dependencias.

La capa común sigue siendo cliente/trabajo/servicios/materiales/pagos/seguimiento; vehículo y condiciones particulares del taller se mantienen delimitados. La biblioteca visual no convierte el piloto en una app universal para cualquier negocio.

## Inicio operativo y cabecera del trabajo

- **Inicio:** Nuevo trabajo, contadores pulsables por estado activo y prioridades (fechas vencidas, detenidos, entregas previstas hoy y terminados pendientes de entrega). Cada tarjeta abre el detalle. Entregados y cancelados se consultan en Trabajos.
- **Tarjeta compartida:** vehículo, cliente, estado y fecha estimada; sin datos privados adicionales ni colores como única indicación.
- **Detalle:** estado y fecha estimada en cabecera. Acción principal según estado: Iniciar trabajo, Terminar trabajo, Continuar trabajo o Entregar vehículo. Iniciar/terminar/continuar guardan con un toque; entrega pide fecha efectiva y confirmación. Acciones secundarias discretas: Detener, Cancelar y Reabrir cuando la matriz lo permita; no hay un Anterior genérico. Motivo para detención/cancelación/reapertura; confirmación de entrega/reapertura/cancelación. Agregar/Cambiar fecha sigue independiente.
- **Sin fecha:** etiqueta explícita, no fecha inventada. Un trabajo vencido y detenido aparece una sola vez en prioridades con ambas indicaciones.
- **Carga/error:** no presentar contadores en cero cuando faltan datos. Mantener reintento; los valores viejos no aparentan información actual. Un resumen parcial se señala, nunca se calcula a partir de una sola página del listado.
- **Borrador:** captura por persona/taller/trabajo; error o respuesta incierta conserva datos. Solo una confirmación válida permite limpiar la intención.

## Pagos dentro del detalle

Pagos y anticipos muestra total registrado actual, pagado neto y saldo (o Sin determinar), con chip independiente del estado operativo. Registrar pago solicita importe y fecha; método opcional y nota bajo Agregar nota. Confirmar deja constancia de dinero recibido, no ejecuta un cobro.

Historial ampliable: abonos y anulaciones con fecha, usuario y motivo/nota. Propietario puede Anular registro con motivo y confirmación, conservando original; operador puede registrar abonos. Anular no devuelve dinero. Intención incierta muestra Reintentar guardado con captura bloqueada, sin opción de crear otro pago o descartar esa intención. Consulta/captura sin disponibilidad conserva reintento, no saldo cero.

## Fotos y videos en el detalle

Apartado **Fotos y videos**: agregar desde galería, tomar foto/grabar video en celular, categoría, descripción opcional, calidad del video, vista previa y guardado. Estado pendiente con reintento visible; archivos listos con **Ver foto/video**. Componente `MediaPreview` común para captura local y archivo privado. [FL-13](functional-flows.md#fl-13--fotos-y-videos) y [contrato](job-media-contract.md) contienen el flujo y sus límites.

## Edición de insumos dentro del detalle

**Editar insumo registrado** permite elegir una línea existente y muestra primero nombre, cantidad, unidad, precio, origen y estado. Reutiliza `ItemInput`, `MaterialOptions`, `OptionalNote` y botones comunes. Compra y detalles / Garantía de la tienda son secciones ampliables; no hay una pantalla de inventario ni campos adicionales obligatorios.

El borrador es independiente de recepción, alta de insumo y edición de servicio. Guardado pendiente bloquea cambios y permite solo reintentar la misma intención. Descartar solicita confirmación y conserva la línea registrada. [Flujo](functional-flows.md#actualizar-un-insumo-sin-duplicarlo) y [contrato](job-items-contract.md#editar-un-insumo-registrado).

## Catálogo de servicios

Acceso desde el menú de Inicio/Trabajos. Lista virtualizada con nombre, precio, garantía, descripción/condiciones disponibles, buscador por nombre y filtros Activos/Archivados. Propietario ve Nuevo, Editar y Archivar/Reactivar; operador consulta.

Formulario separado del trabajo: nombre/precio/descripción; garantía ampliable. Utiliza `ItemInput`, `ActionButton`, `DataState` y el tema Paper común. Confirmación para archivo/reactivación y descarte; guardado ordinario sin confirmación adicional. Vacío, carga, error, permiso de consulta, conflicto y operación pendiente tienen estados explícitos. [Flujo](functional-flows.md#administrar-servicios-reutilizables).

## Tiendas y refacciones

Dos entradas del menú Inicio/Trabajos: **Tiendas** y **Refacciones**. Comparten estructura de catálogo (lista por nombre, Activos/Archivados, Nueva, Editar y Archivar/Reactivar), con formulario específico para cada tipo. Propietario administra; operador consulta. Volver conserva un borrador distinto por catálogo.

Dentro de Detalle → Agregar insumo, **Elegir refacción del catálogo** es opcional y copia datos con confirmación. Dentro de Compra y detalles, **Elegir tienda del catálogo** cambia únicamente la tienda. Ambos permiten seguir con captura manual si no hay fichas o la consulta falla. [Contrato de campos y recuperación](job-items-contract.md#catálogos-de-tiendas-y-refacciones).

## Consulta de garantías dentro del detalle

**Garantías** es una sección de consulta, no otro formulario obligatorio. Expandir **Consultar garantías del trabajo**, elegir Todas / Mano de obra / Piezas e insumos y revisar etiquetas de plazo, inicio, duración y fecha límite. Condiciones/tienda se amplían con **Ver condiciones**. Paginación local cuando hay más de10 conceptos; sin buscador obligatorio ni animaciones nuevas. [Contrato](job-items-contract.md#consulta-de-garantías-y-fechas).

## Fichas e historial de clientes

**Clientes y vehículos** es una entrada compartida del menú de Inicio y Trabajos. Lista virtualizada de clientes con búsqueda por nombre/teléfono; ficha con contacto, nota interna y vehículos sin buscador. Acciones de edición usan un solo `RecordEditor` con campos específicos; captura principal compacta y nota ampliable.

Historial separado: todos los trabajos del cliente o solo los de un vehículo, paginado y con acceso al detalle actual. No ofrecer búsquedas de vehículos dentro de la ficha ni confundir historial con lista de trabajos activos. Sin eliminaciones, transferencia de autos, otro tema o animaciones nuevas. La ficha permite elegir una foto principal a partir de fotos listas de sus trabajos; Inicio, Trabajos e Historial reutilizan esa selección. No confundir evidencia histórica con portada actual.

### Comunicación desde un trabajo

**Detalle → Mensaje al cliente**: destinatario, plantillas, texto editable, resumen opcional y vista previa. Puede abrir WhatsApp o compartir texto con otra aplicación; regresar conserva el borrador. El último contenido preparado se consulta mediante una acción desplegable. No solicita acceso a la agenda ni cambia la ficha del cliente al corregir el destinatario.

### Ajustes del taller

Menú de **Inicio / Trabajos → Ajustes del taller**: identidad en consulta, contacto/firma, plantillas desplegables y preferencia inicial de resumen. Propietario accede a **Editar ajustes**; operador ve consulta sin campos fingidamente editables. Volver conserva captura; descartar elimina solo esa captura y recarga los valores vigentes.

### Archivos para el cliente

Mensaje al cliente incluye un apartado desplegable para elegir foto/video o imagen paginada del texto revisado. Preparar habilita una segunda acción **Compartir archivo preparado**. Cambiar texto/selección invalida ese preparado; regresar conserva la selección pero no los bytes temporales. El mensaje textual continúa como acción independiente.

### Preparación e historial de comunicaciones

En Mensaje al cliente se agrupan **Destinatario y mensaje**, **Vista previa** y **Preparar para compartir**. Plantillas son ampliables y reemplazar conserva su confirmación. **Preparar WhatsApp** o **Preparar texto** conserva el contenido revisado y habilita otra acción explícita para abrir/compartir. Preparación pendiente congela captura; reintento conserva clave y datos. **No compartir esta preparación** libera una preparación todavía no abierta. Al recuperar una preparación sin resultado, comprobar WhatsApp y registrar incertidumbre, nunca abrir automáticamente otra vez.

**Historial de comunicaciones** despliega preparaciones del trabajo, canal, fecha en zona del taller y resultado observable. Elegir una abre su contenido exacto; páginas anterior/siguiente no pierden resúmenes extensos. Resultado pendiente de registro se reintenta sin repetir la apertura. [Contrato y recuperación](customer-communication-contract.md#recuperación-de-una-preparación).

Fotos/videos y PDFs usan filas agrupadas: categoría, disponibilidad, tamaño/dimensiones y acción explícita para consultar; cada PDF explica su contenido antes de generarlo. No cambia la privacidad ni los límites del archivo. Reclamaciones separa falla, antecedentes ampliables y resolución; el error de selección se ubica junto a los conceptos y el de texto junto al campo. Ocultar reclamaciones/intervenciones/reemplazos conserva la captura ya inicializada; no registra ni elimina nada por sí solo.
# Aviso de terminación en el recorrido

En M-03, un trabajo terminado muestra **Revisar aviso de terminación**. Abre la misma pantalla de mensaje, sin un segundo formulario. La sugerencia permite **Incorporar al borrador** u **Omitir aviso**, con confirmación. Incorporar reemplaza teléfono, texto y opción de resumen; conserva la selección de archivo y antecedentes del mensaje. Después se revisa y prepara el contenido por el recorrido normal de compartir.

Un reconocimiento pendiente bloquea edición/preparación mientras se recupera la intención original. Reintentar no abre aplicaciones externas. Si el trabajo o la captura cambiaron, se conserva el mensaje y se ofrece cerrar el pendiente local mediante una decisión explícita; no se modifica por ello el reconocimiento del taller. Un aviso no disponible no impide la redacción manual una vez recuperado el estado local.

# Equipo del taller

Inicio ofrece **Equipo del taller** únicamente al propietario. La pantalla reúne integrantes, estado activo/sin acceso, invitaciones y formulario breve de correo/dirección de la app. **Retirar acceso** y **Revocar invitación** piden confirmación sin eliminar antecedentes. No hay edición arbitraria de roles, contraseñas compartidas, promoción a propietario, cuotas de plan o cobros.

Si un guardado queda incierto, la captura queda congelada y permite reintentar la misma intención; no crea otra invitación. El último enlace local se muestra solo tras confirmar que siga pendiente y vigente. Compartir lo abre mediante una acción humana, sin prometer entrega. Registro/login/aceptación del destinatario es el recorrido de acceso descrito en [acceso y cuentas](access-and-onboarding.md).

### Documentos, reporte y portal de consulta

Detalle → Documentos para el cliente (recepción/entrega); Presupuesto → versión → PDF. Inicio → Reportes por periodo, solo propietario, colapsado inicialmente. Detalle → Seguimiento privado, solo propietario, administración colapsada y confirmación antes de conceder/revocar. Enlace → vista de seguimiento pública de solo lectura con salir/actualizar/error, sin exigir cuenta. [Documentos](customer-documents-contract.md), [enlace](customer-tracking-contract.md).

### Nombres completos en acciones de registros

Selección de negocio muestra nombre y rol por separado. Catálogos de recepción/refacciones/tiendas y selección para editar servicio/insumo usan filas pulsables con nombre completo y chevron; los nombres pueden envolver líneas. Se conservan límites, bloqueos y confirmaciones existentes. Detalle → Cliente ofrece **Ver cliente y equipos**. Encabezados opcionales largos y giro/zona permiten texto envolvente; no cambia la búsqueda, selección ni navegación. [Patrón visual](design-system.md#formularios-progresivos).
