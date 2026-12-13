# Alcance funcional V1 — seguimiento de trabajos

**Documento:** especificación funcional del producto.  
**Plataforma:** React Native + Expo + TypeScript + React Native Paper, con uso Android y administración web.  
**Fecha:** 2026-10-05. **Implementación y evidencia:** [plan técnico](implementation-plan.md).

Este documento define funciones, reglas y límites del sistema. Los importes, duraciones de garantía y condiciones comerciales se configuran con la información del taller y de las tiendas; no se fijan valores arbitrarios.

**Lectura:** [manual visual](../sql/PROCESOS.md) → capacidades de esta especificación → [flujos](functional-flows.md) → [contratos de datos](first-slice-contract.md). La [guía operativa del taller](pilot-validation.md) recoge parámetros de configuración; el estado de construcción no forma parte de las reglas funcionales.

## Familia de negocios

Reparación y mantenimiento de vehículos, dispositivos, equipos y artículos: trabajos con uno o varios servicios, insumos, pagos, entrega y garantías. El giro personaliza etiquetas y valores iniciales; no incorpora flujos de clínicas, entrenadores o cualquier empresa indistintamente. [Giros y contrato de personalización](repair-business-contract.md).

El propietario crea su cuenta y configura su negocio en la app; puede cambiar el giro en Ajustes sin convertir fichas existentes. Las placas solo corresponden a vehículos; los otros bienes pueden identificarse mediante descripción y número de serie.

## 1. Objetivo

### Extensión comercial acordada

La oferta Personal, Negocio y Enterprise, con Gratuito deshabilitado, se define en el [contrato de suscripciones](subscriptions-contract.md). Es una extensión al acceso inicial: no acredita cobros, sucursales agrupadas o cupos implementados, ni cambia automáticamente las cuentas actuales.

Permitir registrar clientes y trabajos, seguir su avance, conservar condiciones de garantía de servicios y componentes, identificar pendientes y preparar comunicaciones al cliente desde una experiencia móvil sencilla.

Centralizar antecedentes y seguimiento para reducir tareas repetitivas y mantener información consultable. La utilidad y facilidad de uso se comprueban mediante recorridos completos del operador.

### Usuarios

- **Operador del taller:** crea trabajos, actualiza estados, registra materiales y pagos, y revisa mensajes.
- **Cliente del taller:** se comunica por WhatsApp y, si se habilita, consulta información autorizada mediante un enlace. No necesita instalar la aplicación.
- **Desarrollador:** configura y mantiene la solución sin exponer datos o credenciales.

El acceso utiliza correo y contraseña de Supabase Auth, perfil personal y rol de propietario/operador por taller, sin controles de licencia o plan. El propietario invita operadores mediante un enlace y administra su acceso. La comercialización mensual y los límites por plan son extensiones; las cuentas y permisos se describen en [Acceso y cuentas](access-and-onboarding.md).

## 2. Producto y capacidades

### Experiencia del producto

- Acceso inicial por correo y contraseña, bienvenida/login y contexto de talleres autorizados; usuario opcional en el perfil, sin controles de impersonación.
- Construir la app del operador en React Native + Expo + TypeScript + React Native Paper, con Android como primer piloto.
- Usar la misma app en navegador para administración/operación desde PC, reutilizando componentes y contratos. No incluye un panel global, roles adicionales o PWA instalable.
- Persistir el dominio en Supabase y verificar cada recorrido contra la base. Preparar antecedentes mediante INSERT y comprobar operaciones con sesiones, según [verificación de BD](database-validation.md).
- Preferir componentes de UI existentes y evitar una fase de mockups visuales elaborados. Conservar un esquema mínimo de navegación, organización de formularios y comportamiento; consultar las [pantallas y navegación](mobile-navigation.md).
- Iniciar la captura dentro de la app, sin pasarla por un bot de WhatsApp.
- Elegir un cliente existente o registrar uno nuevo dentro de «Nuevo trabajo».
- Exigir únicamente nombre para crear un cliente; teléfono, domicilio y nota son opcionales.
- Reutilizar servicios frecuentes con valores editables en el trabajo actual.
- Considerar fotos y videos, duración estimada, notas, anticipos, refacciones y costos.
- Manejar garantía en el formulario del trabajo; sus campos y reglas se definen en las secciones siguientes.
- Conservar garantías de los componentes utilizados y antecedentes para atender una solicitud del cliente sin depender de la memoria del operador.
- Consultar trabajos activos y cambiar su estado.
- Preparar una comunicación al terminar, con redacción del operador o asistencia opcional de IA.
- Mantener bajo el costo y la posibilidad de ampliar el producto a otros negocios.
- Incluir clientes, vehículos, trabajos, servicios, materiales, proveedores, garantías, pagos, estados, seguimiento y notificaciones.
- Guardar el motivo de ingreso del vehículo separado del servicio o diagnóstico posterior.
- Guardar el vehículo con foto para reconocerlo visualmente, no solo por nombre o fecha.
- Iniciar la garantía de mano de obra del taller en la entrega efectiva; copiar duración/cobertura del servicio si existen y permitir que el operador las modifique en el trabajo.
- Registrar la garantía de piezas que ofrece la tienda y sus valores reutilizables en el catálogo de artículos.
- Permitir recepción y atención con o sin anticipo.
- Preparar y compartir mensajes al cliente desde el trabajo en cualquier momento, con plantilla, texto o imagen seleccionada.
- Dejar fuera de V1 los horarios de trabajo/atención y reglas que dependan de ellos.

### Criterios de diseño consolidados para V1

- Catálogo de servicios separado de trabajos concretos; guardar nuevas plantillas mediante una acción explícita.
- Varios servicios identificables dentro de un trabajo, con condiciones particulares. Distinguir lo solicitado al recibir de lo realmente realizado; una solicitud no inicia garantía ni acredita ejecución.
- Ficha de vehículo con historial, garantías por servicio y componente, y registro manual de solicitudes de garantía vinculadas al trabajo original.
- Seis estados iniciales y distinción entre terminado, entregado, pagado y notificado.
- Registro de pagos como movimientos, no como un campo que se sobrescribe.
- Primera versión de comunicaciones asistida, sin envío automático por la API de WhatsApp.
- Núcleo común para negocios de servicios y datos específicos del taller en una extensión delimitada.

### Mapa de capacidades

| Área | Alcance de V1 | Límite |
| --- | --- | --- |
| Clientes y vehículos | Captura, foto identificativa, búsqueda e historial de trabajos. | No exigir datos personales innecesarios ni verificar propiedad del vehículo. |
| Trabajos y servicios | Recepción, catálogo reutilizable, servicios concretos, fechas y estados. | No confundir plantilla con reparación anterior ni agregar facturación. |
| Materiales y proveedores | Piezas por trabajo, procedencia, proveedor, importes y comprobantes. | Catálogo sencillo opcional; sin stock ni compras automáticas. |
| Garantías y revisiones | Condiciones por servicio/componente, antecedentes y atención manual vinculada. | Sin resolución automática ni trámites externos. |
| Importes y pagos | Movimientos, saldo y correcciones trazables. | Sin pasarela, CFDI o contabilidad. |
| Seguimiento | Historial, notas y próxima acción con fecha opcional. | No es un motor universal de procesos. |
| Notificaciones y comunicación | Bandeja interna, pendientes programados acordados y mensajes asistidos en cualquier estado. | Sin horarios de atención, push del teléfono ni envío automático de WhatsApp en V1. |
| Ajustes y acceso | Mensajes, plantillas de garantía, preferencias de avisos y acceso por negocio. | Sin personalización arbitraria de módulos o permisos comerciales complejos. |

La interfaz no necesita una pantalla por entidad: el detalle del trabajo reúne servicios, materiales, garantías, pagos y seguimiento. Este mapa tampoco fija una tabla por fila.

## 3. Recorrido principal

1. Entrar a la aplicación y seleccionar «Nuevo trabajo».
2. Seleccionar cliente existente o capturar un nuevo cliente.
3. Capturar el motivo de ingreso; seleccionar servicios del catálogo o describirlos si ya se conocen.
4. Identificar el vehículo y añadir, cuando corresponda, detalles, fotos, materiales, importes y condiciones de garantía.
5. Revisar y guardar; recibir confirmación dentro de la aplicación.
6. Encontrar el trabajo por cliente/vehículo y foto, actualizar su avance y preparar un mensaje cuando haga falta.
7. Al terminar, revisar una comunicación preparada y elegir si se comparte con el cliente.
8. Confirmar la fecha efectiva de entrega, iniciar la garantía de mano de obra registrada y conservar historial; registrar pagos cuando corresponda, sin exigir anticipo.
9. Si el cliente vuelve por una posible garantía, localizar el trabajo y componente, consultar condiciones y comprobantes, y registrar la revisión sin reemplazar el historial original.

La asistencia de IA ofrece una ruta alternativa para preparar el formulario, no una ruta que omita revisión o confirmación.

## 4. Captura y catálogos

### Cliente

La selección existente permite buscar por nombre o teléfono y reconocer al cliente antes de elegirlo. El nombre no se considera identificador único: puede haber homónimos.

Un nuevo cliente permite nombre, teléfono, domicilio y nota interna. Sin teléfono puede existir cliente y trabajo, pero la comunicación por WhatsApp no tiene destinatario disponible. Cambiar información en un trabajo no debe modificar silenciosamente la ficha del cliente.

Cliente nuevo y trabajo deben guardarse de manera consistente. Un fallo o reintento no debe crear clientes repetidos ni trabajos incompletos.

### Vehículo e historial

Ficha reutilizable asociada a un cliente y vinculada a sus trabajos. Un cliente puede tener varios vehículos. Al seleccionarlo se propone el último utilizado; si no hay antecedentes, el primero registrado. Se puede elegir otro de sus vehículos o capturar uno nuevo, que queda asociado a ese cliente. Descripción reconocible, foto identificativa, marca/modelo cuando se conozcan, placa opcional y notas internas. El operador puede elegir un vehículo existente o capturarlo dentro del trabajo y tomar/seleccionar una foto. La foto se muestra como miniatura en la búsqueda de vehículos y en las tarjetas/detalle de sus trabajos; si falta o falla su carga, se muestra identificación textual y se permite añadirla después. No se exige placa, VIN, serie ni foto para recibirlo.

El kilometraje se registra como lectura de una visita con fecha, no sobrescribiendo un único valor histórico. La persona que solicita un trabajo no se presume propietaria del vehículo. Un cambio de contacto no reasigna trabajos anteriores ni da al cliente acceso al historial completo del vehículo.

### Catálogo de servicios frente a trabajos reales

Una plantilla puede aportar nombre, descripción, duración y precio orientativos, además de duración de garantía de mano de obra, cobertura y condiciones predeterminadas si se han definido. Al utilizarla se copian valores al servicio del trabajo; el operador puede modificarlos, incluida la cantidad de meses o la cobertura, sin cambiar la plantilla.

- Editar el trabajo no cambia la plantilla.
- Editar la plantilla no cambia trabajos anteriores.
- No se copian clientes, fotos, pagos o notas particulares de trabajos anteriores al catálogo.
- Un servicio nuevo solo se incorpora al catálogo mediante una acción explícita para evitar duplicados y entradas demasiado particulares.

V1 propone varios servicios identificables dentro de un trabajo para separar descripción, precio y garantía. Cada servicio concreto conserva los valores utilizados aunque cambie o se archive la plantilla. Esto no implica implementar facturación ni un sistema de paquetes.

### Datos del trabajo

Captura mínima: cliente, vehículo reconocible y un campo «Motivo de ingreso / problema reportado». Este campo guarda por qué se trajo el vehículo, aunque todavía no exista un diagnóstico ni un servicio seleccionado. La redacción recibida no se reemplaza al elegir un servicio; diagnóstico, intervenciones y notas posteriores se registran por separado. La identificación textual mínima del vehículo debe validarse con el taller; no se añaden más campos obligatorios por intuición.

Detalles opcionales: duración estimada, fecha prevista de entrega, notas internas, información compartible, fotos, materiales e importes. Duración y fecha de entrega son conceptos diferentes.

Las secciones opcionales se despliegan cuando se necesitan. Notas, texto original y fotos son internos por defecto; compartir requiere selección explícita.

### Garantía del trabajo

**Solicitud del usuario:** registrar garantías del trabajo y de sus componentes para poder consultar antecedentes y atender garantías. **Diseño recomendado:** separar condiciones de servicio y de componente; no usar un único campo que mezcle ambas.

| Registro | Información |
| --- | --- |
| Garantía del servicio/mano de obra | Ofrecida por el taller; servicio cubierto, cobertura y condiciones editables, duración/unidad y fecha de entrega efectiva como inicio. Los valores del catálogo son predeterminados, no un compromiso automático sin revisión. |
| Garantía del componente | Ofrecida por la tienda; componente concreto, tienda, fecha de compra como inicio, fecha de instalación si existe, cobertura, duración y comprobantes. Marca, modelo, número de parte y serie son opcionales. |

La captura comienza con una sección desplegable y valores reutilizables; los datos todavía desconocidos quedan señalados, no se inventan ni bloquean la recepción. Puede completarse durante el trabajo. Las fechas de compra, instalación, entrega e inicio de garantía son distintas, aunque coincidan en un caso.

#### Condiciones y vigencia

- Relacionar cada garantía con su servicio o componente. Aplicar una condición a varios conceptos requiere selección explícita, no extenderla a todo el trabajo por defecto.
- Distinguir «garantía sin especificar» de condiciones registradas; un campo vacío no demuestra ausencia de cobertura.
- Registrar duración y unidad cuando corresponda. Un límite de uso, como kilómetros, requiere lectura de referencia, regla aplicable y lectura actual para evaluarlo; no basta una fecha. No presumir si los límites se combinan o cuál prevalece.
- Calcular y mostrar vencimiento solo con datos suficientes y reglas definidas; señalar «faltan datos» cuando no pueda determinarse. El resultado describe las condiciones registradas, no acepta ni rechaza automáticamente una reclamación. Para duraciones positivas en meses, la consulta usa meses de calendario desde la fecha de inicio: conserva el día y, si no existe en el mes destino, usa su último día. La fecha límite calculada se incluye en el plazo; al día siguiente se muestra vencido. Cero meses se muestra explícitamente sin calcular un periodo positivo ni concluir ausencia de cobertura. Servicios todavía solicitados no se consideran realizados por entregar el vehículo.
- La garantía de mano de obra inicia al confirmar la entrega efectiva del vehículo, no al crear o terminar el trabajo ni por una fecha prevista. Antes de entregar se muestran las condiciones preparadas y el inicio pendiente. Corregir la entrega conserva motivo/historial; repetir el cambio de estado o reabrir no reinicia la garantía.
- La garantía de tienda inicia en la fecha de compra registrada, según la aclaración del usuario; no en la instalación ni entrega del vehículo. Sin fecha de compra confirmada se muestra el dato pendiente y no se inventa una vigencia. Conservar comprobante y condiciones de la adquisición; un ajuste del taller no extiende automáticamente la cobertura de la tienda.
- Duración, cobertura y condiciones de mano de obra se copian del servicio cuando existen y son editables en ese trabajo. Si no hay valores predeterminados, el operador los captura o deja explícitamente pendientes; no se asignan meses por defecto inventados.
- Registrar condiciones y exclusiones que comunica el operador, incluidos uso o daño por mal uso si forman parte de sus condiciones. En una revisión se guardan evidencia y valoración manual; la IA no clasifica automáticamente un caso como cubierto/no cubierto ni altera condiciones por interpretar una foto o nota.
- Conservar correcciones con autor, fecha y motivo. Una sustitución enlaza el componente nuevo y sus propias condiciones; no borra la pieza anterior ni reinicia todas las garantías.
- Tickets, facturas y documentos de proveedor son internos por defecto y se almacenan con el mismo control de acceso que los demás adjuntos. Las condiciones y archivos para el cliente se seleccionan explícitamente. La IA no inventa, amplía ni reduce cobertura.

#### Consulta y atención cuando el cliente vuelve

Recomendación para V1: historial de trabajos desde cliente y vehículo; búsqueda por cliente, teléfono, identificación del vehículo o referencia del trabajo. La placa es opcional y no sustituye la relación interna entre vehículo y trabajos.

En el detalle, «Registrar revisión de garantía» crea un registro ligado al trabajo y al servicio/componente reclamado, con fecha, problema reportado, fotos o comprobantes opcionales y notas de revisión. Estados operativos simples: por revisar, en atención y cerrada. El cierre registra resolución y motivo del operador; no es una decisión automática del sistema.

Si requiere una nueva intervención, se registra un trabajo relacionado con el original. Se conservan por separado piezas, mano de obra, importes y pagos de esa intervención; nunca se presupone costo cero, devolución, aprobación del proveedor o cambio de la cobertura original.

No se incorpora un portal de reclamaciones, devolución automática, trámite con proveedores ni resolución mediante IA. Los recordatorios de vencimiento son una evolución posterior; no se envían automáticamente al cliente por registrar una garantía.

### Ajustes de mensajes y garantías

Configuración limitada por negocio, no un constructor universal de procesos:

- Mensajes: plantillas por evento, firma y preferencias de tono; vista previa del contenido seleccionado, asistencia opcional de IA y alternativa sin IA. Mantener revisión y envío asistido.
- Garantías: plantillas de mano de obra por servicio con duración, cobertura y condiciones editables en cada trabajo. El catálogo de artículos guarda plantillas de garantía de tienda vinculadas a la tienda aplicable; no se usa la plantilla del taller para piezas ni una condición de una tienda para todas las compras.
- Seleccionar una plantilla copia sus condiciones al registro para revisión. Cambiar Ajustes o catálogo no modifica trabajos, garantías ni comunicaciones ya guardados. Las correcciones posteriores son explícitas y trazables.
- La configuración no permite exponer datos internos, omitir controles de acceso ni habilitar canales de pago no configurados. Credenciales y límites técnicos de consumo se gestionan fuera de formularios ordinarios del operador.
- Avisos: habilitar tipos de pendientes y anticipación cuando corresponda. V1 no configura horarios laborales, apertura/cierre o diferimiento por horario de atención. La zona horaria/frecuencia técnica de los procesos se define en el diseño, sin exigir una agenda laboral al operador. No permitir cambiar libremente los significados de los estados que activan automatizaciones.

## 5. Materiales e importes

### Materiales por trabajo

Registro: descripción, cantidad y unidad; quién los proporciona; estado pendiente, conseguido o utilizado; costo de compra, precio al cliente y nota opcionales.

En la interfaz se agrupan como «Materiales e insumos» del trabajo, incluyendo refacciones. Cada pieza permite consultar tienda, fecha de compra, comprobante y garantía sin salir de su detalle. No limitar el apartado a «utilizados»: también muestra lo pendiente de conseguir y lo comprado todavía sin instalar. La garantía de mano de obra permanece en el servicio, no en este apartado.

Un componente con garantía tiene referencia dentro del trabajo y condiciones propias, según la sección de garantía. No todos los consumibles necesitan una ficha detallada. Componentes con series o condiciones distintas se distinguen aunque tengan el mismo nombre; agrupar unidades solo cuando comparten condiciones verificadas.

La compatibilidad de una refacción con un vehículo es información del módulo de taller, no un requisito de todos los negocios. Conseguir una pieza no equivale a instalarla.

V1 registra materiales asociados al trabajo. No administra stock, reservas, compras, recepción de mercancías ni descuenta existencias automáticamente.

### Catálogo de artículos y tiendas

El catálogo reutiliza nombre, marca, referencia y unidad y distingue piezas, insumos y herramientas. Puede guardar condiciones de garantía de la tienda aplicable. Una entrada de catálogo es una plantilla: no demuestra una compra ni inicia una garantía. La pieza concreta conserva su cantidad, estado, tienda, precios, serie, comprobante y condiciones copiadas para revisión; actualizar el catálogo no cambia ese antecedente. Puede registrarse un material sin crear una entrada de catálogo.

Para el piloto, la interfaz llama «Tiendas» a los proveedores donde se compran las refacciones. Nombre identifica la ficha; contacto, dirección y nota son opcionales. Puede elegirse una tienda guardada o registrarla en el contexto de la pieza. Si el origen todavía no se conoce, se marca pendiente, no se inventa una tienda. El origen y comprobante se conservan aunque cambie la ficha de la tienda.

Una herramienta adquirida para el taller puede conservar tienda, fecha, comprobante y garantía sin asociarse obligatoriamente a un trabajo de cliente. Catalogarla no la convierte en una pieza instalada o un cargo al cliente. Esto no agrega stock, préstamos, depreciación ni compras automáticas.

El lugar de compra y quien ofrece la garantía no siempre coinciden: se conservan como conceptos distintos. No se implementan cuentas por pagar, órdenes de compra ni una integración con tiendas por registrar proveedores.

### Importes y pagos manuales

Separar importe estimado, importe acordado, pagos registrados y saldo. Separar costo interno de compra de precio al cliente. Ninguna cifra ni cobro se infiere a partir del texto libre sin revisión.

Registro de anticipos y pagos: movimientos con importe, fecha, tipo, usuario y nota; método opcional. Una corrección o devolución es un movimiento relacionado con motivo, no la eliminación silenciosa del original. Registrar una devolución significa dejar constancia manual, no ejecutar una transferencia.

El anticipo es opcional: se puede recibir, guardar y atender un trabajo sin registrar ningún pago. No se crean movimientos de pago inexistentes por importe cero para cumplir el formulario; el saldo pendiente no bloquea por sí solo el avance operativo.

Reglas de pagos:

- Moneda única del piloto: MXN. Mostrar importes con dos decimales; precisión de cantidades y reglas de redondeo se fijan en el diseño antes de implementar.
- El total acordado se deriva de servicios y materiales cobrables. Marcar explícitamente materiales incluidos en el precio de un servicio para no sumarlos otra vez; el costo interno no se usa como precio al cliente.
- Saldo = total acordado menos pagos netos registrados. Distinguir pendiente, parcial, cubierto y saldo a favor a partir de importes, no de un interruptor manual «pagado». Sin importe acordado suficiente, mostrar saldo sin determinar, no cero.
- Cambiar un precio acordado después de registrar pagos o compartirlo requiere revisión explícita y motivo; conserva antecedentes y recalcula saldo sin modificar movimientos previos.
- Cancelar, entregar o atender una garantía no genera devoluciones, cobros o liquidaciones automáticas.

V1 no procesa pagos, calcula impuestos, emite CFDI ni reemplaza la contabilidad. No se presenta una estimación de ganancia como resultado contable.

## 6. Estados y seguimiento

Estados del trabajo:

- **Recibido:** registrado y sin iniciar; identificador técnico `new`.
- **En proceso:** se está atendiendo.
- **Detenido:** requiere motivo, por ejemplo falta de pieza o autorización.
- **Terminado:** listo para entregar.
- **Entregado:** recibido por el cliente.
- **Cancelado:** no continuará; conserva historial.

Cada cambio guarda fecha, usuario y motivo cuando corresponda. La siguiente matriz define las transiciones del recorrido V1; no es un motor de estados configurable:

| Estado actual | Transiciones ordinarias |
| --- | --- |
| Recibido | En proceso, Detenido, Cancelado. |
| En proceso | Detenido, Terminado, Cancelado. |
| Detenido | En proceso, Cancelado. |
| Terminado | Entregado; En proceso mediante reapertura explícita con motivo; Cancelado con motivo. |
| Entregado | Sin reapertura ordinaria: una atención posterior se registra como revisión/intervención relacionada. |
| Cancelado | Recibido mediante reapertura explícita con motivo; no revierte cobros ni devoluciones. |

Entrar a Detenido o Cancelado exige motivo. Confirmar Entregado exige fecha efectiva de entrega. Transiciones fuera de la matriz se rechazan sin alterar registros; guardar otra vez el mismo estado no crea una nueva transición. Una entrega registrada por error requiere un flujo de corrección explícito, separado de una nueva atención, cuyo detalle y permisos se cerrarán antes de implementar esa corrección.

Terminado no implica entregado, pagado ni cliente notificado. Una reapertura deja historial y no debe generar reenvíos sin control.

El listado permite búsqueda y filtros por estado. El detalle reúne servicios, materiales, garantías, notas, fotos, importes, revisiones de garantía e historial.

### Fecha estimada del trabajo

La entrega estimada es una fecha manual y opcional para el trabajo completo. El operador la fija después de valorar servicios, disponibilidad y pendientes; no se suman automáticamente duraciones ni se exigen horas de mano de obra. Puede agregarla, cambiarla o quitarla mientras el trabajo no esté entregado/cancelado, conservando antes/después, autor y fecha del cambio. No puede ser anterior a la recepción; puede quedar vencida y corregirse después, sin cambiar automáticamente el estado.

Sin fecha se muestra «Sin fecha estimada». Vencida u hoy se identifica usando el día local del taller. No representa cita, promesa aceptada, entrega efectiva, aviso enviado ni inicio de garantía. La fecha efectiva de entrega es independiente, no anterior a la recepción ni futura; no se reemplaza al repetir una confirmación.

### Seguimiento e historial

Separar el historial automático de cambios de las notas del operador y de los pendientes por atender. Una nota de seguimiento puede indicar siguiente acción y fecha prevista; un motivo de detención se mantiene hasta que el operador resuelve o cambia la situación con registro del cambio.

Trabajo, pago, material, comunicación y revisión de garantía tienen estados independientes. No usar un catálogo global de estados que permita declarar pagada una orden mediante un cambio operativo. V1 utiliza estados operativos definidos; personalizar nombres o transiciones queda fuera de un editor libre.

Las acciones repetidas sin cambio real no duplican eventos ni avisos. Si hay actualizaciones concurrentes, detectar el conflicto y conservar la información; no sobrescribir silenciosamente el cambio de otro dispositivo. Los flujos utilizan la matriz de esta sección; no mantienen otra versión de las transiciones.

## 7. Notificaciones, automatizaciones y comunicaciones

### Confirmación de creación

Al guardar correctamente se confirma dentro de la aplicación y se muestra el registro. No se requiere un mensaje de WhatsApp para confirmar una acción realizada en la app.

### Mensaje al cliente en cualquier momento

La acción «Mensaje al cliente» está disponible desde el detalle en cualquier estado, sin exigir terminar el trabajo. Permite texto libre o plantilla de recepción, avance, detención, terminación u otro mensaje manual. El operador revisa destinatario y contenido y puede seleccionar fotos, una imagen de resumen o un enlace autorizado.

Una imagen de plantilla/resumen se prepara desde datos guardados mediante código; no requiere generación de imágenes con IA. Su composición y la ruta de compartir archivos se verifican en el diseño móvil: un enlace con texto preparado no se presume capaz de adjuntar una imagen. Compartir texto e imágenes puede requerir acciones distintas, siempre revisadas por el operador.

Crear o compartir un mensaje no cambia el estado operativo, no registra un pago ni confirma una entrega del vehículo. Un intento manual nuevo se distingue de un reintento del mismo intento; se registra solo el resultado observable. Sin teléfono, informar que falta el destinatario y permitir continuar trabajando. No se programa su envío ni se aplican horarios laborales en V1.

### Aviso de trabajo terminado

Operación:

1. Confirmar y guardar una transición válida a terminado.
2. Registrar el evento y preparar una comunicación sin duplicarla por reintentos.
3. Comprobar destinatario y seleccionar información autorizada.
4. Revisar mensaje, enlace y fotos opcionales.
5. Abrir WhatsApp con el texto preparado; el operador realiza el envío.

Se ofrecen plantilla fija sin IA, texto del operador y mejora opcional de redacción mediante IA. Ningún mensaje inventa reparaciones, costos, garantías o compromisos.

Un fallo al preparar o compartir no deshace la terminación ni crea un trabajo nuevo. Una comunicación puede omitirse; no se bloquea un trabajo porque el cliente no tenga teléfono.

**Límite del envío asistido:** abrir WhatsApp no acredita que se envió, entregó o leyó el mensaje. El registro debe reflejar solo lo comprobable. El envío automático y confirmaciones del proveedor son una fase posterior, con API oficial, reglas y costos por validar.

### Enlace de consulta e imágenes

La página del cliente muestra únicamente información elegida para compartir. No expone notas internas, costos de compra, otros trabajos ni datos de otros clientes.

El mecanismo de acceso limitado, caducidad y revocación debe diseñarse y probarse antes de habilitar enlaces reales. Un enlace compartido puede llegar a otra persona: no se presume verificación de identidad. V1 no incluye autorización de presupuestos desde ese enlace sin un contrato adicional.

Las fotos se seleccionan explícitamente. Una imagen de resumen, si se decide incluirla, puede producirse desde datos guardados mediante código; no requiere generación de imágenes con IA.

### Pendientes internos

Bandeja interna con fecha prevista próxima o superada, materiales pendientes, trabajos detenidos, revisiones de garantía pendientes y comunicación final por preparar. Cada aviso identifica negocio, motivo y trabajo/revisión, guarda su fecha y permite consultar el origen. Las reglas y anticipaciones se acuerdan antes de activar recordatorios programados.

- Lectura y atención son conceptos separados: leer o descartar un aviso no cambia el estado del trabajo ni resuelve una pieza pendiente.
- Evitar repetir el mismo aviso por una condición persistente o reintento. Definir cuándo una nueva fecha, transición o pendiente vuelve a justificarlo.
- Si cambia la fecha o se resuelve/cancela el origen, actualizar o retirar los avisos que ya no aplican, conservando trazabilidad.
- Generar pendientes por reglas sin IA; el proceso programado persiste su resultado aunque la app esté cerrada. La visualización ocurre al abrirla: no implica una notificación del sistema Android.
- Bandeja interna, confirmación de guardado y comunicación al cliente son mecanismos distintos. Push, SMS, correo externo y WhatsApp automático quedan para una fase posterior.

Para acreditar automatización programada se prueba que funciona sin tener la aplicación abierta; no basta una consulta ejecutada al abrir la pantalla.

### Contrato mínimo de una automatización

Cada regla acordada define evento o condición, negocio y registro de origen, datos necesarios, acción autorizada, revisión humana cuando corresponda, control de repetición, resultado observable y recuperación. Un fallo externo no revierte un trabajo guardado. Reintentos limitados; si el resultado de un envío futuro fuera incierto, comprobarlo antes de repetir el efecto.

Frecuencia técnica, zona horaria, retención del historial y presupuesto de ejecución se fijan en el diseño; no se presume ejecución ilimitada ni recuperación solo desde registros temporales de una herramienta. Esto no incorpora horarios de trabajo del taller.

## 8. Asistencia de IA y presupuesto

La función «Organizar texto» prepara datos estructurados a partir de una nota. Debe mantener el original como nota interna, señalar datos faltantes y permitir corregir antes de guardar.

- La IA no diagnostica ni decide precios, compras, pagos o estados por su cuenta.
- Si falla o se agota el presupuesto, el formulario manual sigue disponible.
- Se limita longitud de entrada, consumo y número de intentos desde el backend.
- El operador solicita explícitamente organizar texto o mejorar una redacción.
- No se usa IA para búsquedas normales, cambios de estado, cálculos o recordatorios por fecha.
- Se minimizan datos personales enviados al proveedor; no se incluyen secretos.

Proveedor, modelo, presupuesto numérico y política de datos quedan pendientes. El presupuesto incluye también base de datos, almacenamiento, ejecución de automatizaciones, distribución y mensajería; no se promete costo total cero ni disponibilidad permanente de planes gratuitos.

## 9. Base reutilizable y límites

**Núcleo del producto:** negocios y acceso, clientes, catálogo de servicios, trabajos, materiales por trabajo y catálogo opcional, proveedores, condiciones de garantía y revisiones vinculadas, pagos manuales, historial, notificaciones internas, comunicaciones y ajustes acotados.

**Extensión del taller:** ficha del vehículo e historial asociado, identificación de refacciones y lecturas de kilometraje cuando sean necesarias. Coberturas y proveedores pertenecen al registro común; el criterio de uso específico depende del giro. Reparación de otros equipos o servicios de instalación son posibles expansiones por validar, no giros ya soportados.

### Relaciones conceptuales, no esquema SQL

- Un negocio contiene sus clientes, catálogos, proveedores, trabajos y configuración; los accesos también limitan adjuntos, avisos y automatizaciones.
- Un trabajo identifica cliente y vehículo del taller, y contiene sus servicios, materiales, movimientos de pago, seguimiento y comunicaciones.
- Una garantía identifica el servicio o artículo adquirido concreto y sus condiciones, no solo la plantilla del catálogo; una revisión referencia el antecedente y puede originar una intervención relacionada. Una herramienta del taller puede tener registro de adquisición/garantía sin trabajo de cliente.
- Un aviso referencia su origen y no reemplaza el estado de la operación. Un archivo se vincula al registro pertinente y conserva reglas de visibilidad.

No se requiere un catálogo maestro universal de vehículos, productos o proveedores compartido entre negocios. El diseño físico definirá identificadores, relaciones y validaciones; no se creará una tabla por cada concepto sin justificarla.

Preparar datos y acceso por negocio no equivale a implementar un SaaS comercial. Antes de incorporar otros negocios deben probarse permisos en el backend y almacenamiento, no solo filtros en la interfaz. Las automatizaciones también deben respetar ese aislamiento.

No se construyen en V1 un creador de módulos, campos arbitrarios, motor universal de procesos, horarios laborales/de atención, agenda de citas, punto de venta, inventario completo, compras automáticas, contabilidad, facturación, pasarela de pago, bot de WhatsApp ni una app para cada cliente final.

Funcionamiento offline con sincronización queda fuera de V1; debe reconsiderarse si la conectividad del taller lo exige. Incluso trabajando conectado, no se descarta una captura por un fallo de red ni se muestra como guardada si no lo está.

### Resguardo y operación mínima del piloto

Requisitos de operación y resguardo:

- Acceso identificado, cierre de sesión y recuperación de acceso para el operador. Verificar separación entre negocios mediante sesiones y consultas contra la base.
- Archivar clientes, catálogos o proveedores sin romper referencias históricas. Cancelar trabajos no borra pagos, garantías o comprobantes; definir conservación y eliminación autorizada antes de operar con datos reales.
- Archivos privados por defecto, tipos/tamaños y cuota definidos. Si falla una carga, señalarlo y permitir recuperarla sin perder el trabajo ni mostrar el adjunto como guardado.
- Preparar exportación autorizada de registros y una estrategia de copia/restauración que incluya los comprobantes. Verificar recuperación de registros persistidos; un CSV solo no demuestra recuperación de fotografías.
- Conservar textos e importes históricos ante cambios del catálogo/configuración. Señalar conflictos de edición y errores de red; límites de IA y almacenamiento no deben impedir consultar antecedentes guardados.

## 10. Criterios funcionales

Estos criterios definen los efectos requeridos y se desarrollan en los [escenarios de aceptación](acceptance-scenarios.md), con trazabilidad por CA. La ejecución y sus resultados se registran en el plan técnico.

- **CA-01:** crear trabajo con cliente existente y con cliente nuevo, sin duplicar registros por reintento.
- **CA-02:** operar sin teléfono y señalar correctamente la imposibilidad de avisar por WhatsApp.
- **CA-03:** editar un servicio seleccionado sin cambiar catálogo o trabajos anteriores.
- **CA-04:** la IA no inventa campos faltantes; un fallo de IA no impide captura manual.
- **CA-05:** consultar, filtrar y actualizar trabajos con historial verificable.
- **CA-06:** distinguir material pendiente, conseguido y utilizado; no simular control de stock.
- **CA-07:** conservar pagos registrados y distinguir estado operativo de saldo.
- **CA-08:** terminar prepara un aviso sin duplicación; un fallo de comunicación no pierde el trabajo.
- **CA-09:** el envío asistido no se presenta como entrega confirmada.
- **CA-10:** notas internas, costos y datos ajenos no aparecen en la consulta del cliente.
- **CA-11:** dos negocios independientes no pueden acceder a datos o archivos del otro mediante la app, backend o automatizaciones.
- **CA-12:** un fallo de conexión conserva la captura y un reintento no duplica el efecto.
- **CA-13:** un proceso programado acordado produce el pendiente esperado sin abrir la app.
- **CA-14:** el operador del taller puede completar el recorrido principal y explicar sus pendientes; las dificultades observadas quedan registradas para corregirlas.
- **CA-15:** registrar y consultar condiciones de garantía sin confundir campos vacíos con ausencia de cobertura; editar valores predeterminados no modifica trabajos existentes y la comunicación no inventa condiciones. El cálculo de vigencia se prueba tras acordar sus reglas.
- **CA-16:** consultar desde cliente/vehículo las garantías separadas de servicio y componente con sus condiciones y comprobantes; no aplicar automáticamente condiciones del taller a una pieza del proveedor ni compartir documentos internos.
- **CA-17:** registrar una revisión y, cuando corresponda, una intervención relacionada, manteniendo el trabajo, componente y condiciones originales; una sustitución no borra antecedentes ni reinicia coberturas ajenas.
- **CA-18:** no presentar una vigencia calculada sin fecha/reglas suficientes o sin lectura actual cuando el límite depende de uso; señalar datos faltantes y conservar la revisión manual.
- **CA-19:** seleccionar o registrar proveedor/material sin exigir catálogo o stock; editar o archivar el catálogo no cambia componentes de trabajos anteriores.
- **CA-20:** calcular saldo sin duplicar materiales incluidos; conservar correcciones/devoluciones y reconocer saldo a favor o importe todavía sin determinar.
- **CA-21:** generar un aviso interno sin abrir la app, no duplicarlo por reintento y retirar el pendiente que dejó de aplicar; leerlo no modifica el estado operativo.
- **CA-22:** un cambio de fecha o reapertura no ocasiona avisos obsoletos ni reenvíos sin control; las transiciones no autorizadas se rechazan sin perder historial.
- **CA-23:** un fallo al cargar un comprobante conserva el trabajo, informa el adjunto pendiente y permite recuperarlo sin duplicación ni exposición pública.
- **CA-24:** restaurar datos y adjuntos de un caso registrado y verificar sus vínculos; archivar catálogos conserva antecedentes y pagos.
- **CA-25:** ante una edición concurrente, señalar el conflicto sin reemplazar silenciosamente el cambio previo de otro dispositivo.
- **CA-26:** guardar el motivo de ingreso sin diagnóstico o servicio definido y conservarlo al agregar servicios; recibir y atender sin anticipo ni movimientos de pago inexistentes.
- **CA-27:** reconocer un vehículo por su foto en selección/listado y reutilizar su ficha; una carga fallida conserva la identificación textual y permite añadir la foto después.
- **CA-28:** iniciar la garantía de mano de obra solo con entrega efectiva confirmada; una fecha prevista, terminación, reintento o reapertura no la inicia/reinicia. La garantía de tienda empieza en la compra registrada, no al utilizar la pieza o entregar el vehículo; si falta esa fecha no se calcula una vigencia inventada.
- **CA-29:** copiar y editar duración, cobertura y condiciones de mano de obra sin cambiar el servicio del catálogo; copiar condiciones de tienda solo a la adquisición aplicable, sin activarlas por crear una plantilla ni cambiar compras anteriores.
- **CA-30:** preparar un mensaje manual de avance/detención con imagen seleccionada desde cualquier estado, sin cambiar trabajo, saldo o entrega; probar la ruta de compartir texto/archivo sin declarar envío confirmado por abrir WhatsApp.

## 11. Configuración y mantenimiento

### Documentos y consulta del cliente

El negocio puede generar PDF de recepción, de una versión concreta del presupuesto y de entrega efectiva, con datos aptos para el cliente. Son copias informativas, no facturas, firmas digitales ni comprobantes bancarios. El propietario consulta reportes por periodo distinguiendo pagos netos, saldo actual y terminaciones; no se presentan como ganancias. [Definiciones](customer-documents-contract.md).

El propietario puede conceder consulta temporal por enlace privado, sin crear una cuenta para el cliente: estado, fecha estimada y última versión del presupuesto. Quien tenga el enlace puede leerlo hasta vencimiento o revocación. No permite editar, aceptar presupuestos o pagar; no expone datos internos ni todos los trabajos del negocio. [Uso y privacidad](customer-tracking-contract.md).

La revisión documental cubrió recepción, servicios, piezas, pagos, seguimiento, comunicación, entrega y regreso por garantía. Completó faltantes de proveedores, bandeja interna, estados independientes, saldos, cargas fallidas, archivo, concurrencia y recuperación. Es una revisión de coherencia documental, no una validación con el operador ni una prueba de funcionamiento de una aplicación.

No se identificó una necesidad justificada de más módulos para iniciar el piloto; debe contrastarse con el operador. Resolver los siguientes puntos por evidencia, sin exigir todas las respuestas en una sola conversación:

Los parámetros comerciales se registran por servicio, adquisición y tienda. Las decisiones de implementación, seguridad, precisión monetaria y ejecución de procesos se gestionan en el [plan técnico](implementation-plan.md), sin alterar las reglas del negocio.

La documentación técnica y las instrucciones de programación referencian esta especificación. Un cambio de comportamiento debe actualizar su fuente y los escenarios correspondientes.

## Referencias técnicas de orientación

Estas referencias orientan las decisiones técnicas restantes; no fijan versiones, infraestructura ni precios:

- [Supabase: protección de filas con RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [WhatsApp: conversación con texto preparado](https://faq.whatsapp.com/5913398998672934).
- [WhatsApp Business Platform: condiciones de precios](https://whatsappbusiness.com/es-la/products/platform-pricing/).
- [Expo: distribución interna](https://docs.expo.dev/build/internal-distribution/).
- [React Native: inicio y frameworks](https://reactnative.dev/docs/environment-setup).

### Evidencias del trabajo

Fotos y videos opcionales para identificar el vehículo, documentar recepción y mostrar avances, privados del taller. El archivo se prepara antes de subir y un fallo conserva una captura recuperable. Uso en [FL-13](functional-flows.md#fl-13--fotos-y-videos); límites y recuperación en [contrato de archivos](job-media-contract.md).
