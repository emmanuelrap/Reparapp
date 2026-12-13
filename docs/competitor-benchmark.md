# Patrones de alternativas existentes — propuestas para el piloto

**Fecha de consulta:** 2026-10-02.  
**Estado:** investigación pública y recomendaciones pendientes de aprobación.  
**Fuente del comportamiento del producto:** [Alcance V1](product-scope.md), sin modificaciones por esta investigación.

## Resultado

Podemos adaptar patrones de captura, seguimiento y comunicación ya utilizados en el mercado. No necesitamos copiar pantallas completas ni aumentar V1 para igualar catálogos de funciones de sistemas maduros.

Prioridad propuesta: captura sin cambios de pantalla, trabajo como centro de operación, historial visible y comunicación basada en eventos. La expansión a otros giros debe reutilizar conceptos, no campos mecánicos obligatorios.

## Alcance de la evidencia

- Revisadas páginas oficiales, documentación de ayuda y explicaciones escritas de tutoriales públicos.
- No se crearon cuentas, contrataron servicios ni ejecutaron flujos reales de esos productos.
- El intento de abrir el navegador para inspección visual expiró; no se verificaron interacciones ni capturas directamente en una sesión operativa.
- Un comportamiento documentado por un proveedor no demuestra su calidad, seguridad, disponibilidad o comodidad en el teléfono del piloto.
- Se adaptan ideas funcionales; no se copian código, textos comerciales, marcas, ilustraciones ni diseños pixel a pixel.
- Este documento no incorpora automáticamente funciones al alcance ni selecciona definitivamente PWA frente a React Native.

## 1. Patrones documentados y adaptación propuesta

### BEN-01. Recepción sin volver a capturar al cliente

**Documentado:** el tutorial de Protaller describe buscar un cliente existente, recuperar datos del vehículo y completar la recepción. Enlaza también el flujo de cliente nuevo dentro de la orden. [Tutorial oficial](https://www.protaller.mx/tutoriales/crea-una-orden-de-servicio).

**Adaptación:** mantener «Cliente existente / Cliente nuevo» en el formulario. Si ya existen vehículos asociados, permitir elegirlos y corregir datos de esta visita. No tomar un kilometraje anterior como medición actual. No exigir RFC, combustible o todos los campos del proveedor.

**Prioridad:** consolidar el flujo V1; la ficha reutilizable del vehículo necesita aprobación adicional.

### BEN-02. Una operación común con información del giro

**Documentado:** Orderry utiliza órdenes con denominaciones, tipos de formulario y estados iniciales distintos según la actividad. Ofrece varias vistas del listado. [Conceptos de órdenes](https://help.orderry.com/en/articles/9133862-work-orders-general-information).

**Adaptación:** conservar «trabajo» como concepto común y separar los datos del vehículo de los campos compartidos. En otros giros puede tratarse de un equipo o ubicación, o no existir un objeto físico. No crear ahora un editor universal de formularios.

**Prioridad:** criterio de diseño; el segundo giro se prueba posteriormente, no se declara soportado.

### BEN-03. Captura breve, detalles que pueden agregarse después

**Documentado:** la guía de creación de Orderry permite incorporar servicios y piezas al crear la orden o después del diagnóstico. También distingue guardar y continuar en el detalle. [Creación de órdenes](https://help.orderry.com/en/articles/9278180-how-to-create-work-orders-on-the-workflows-page).

**Adaptación:** no exigir un presupuesto final para recibir el trabajo. Mostrar primero lo imprescindible y desplegar materiales, fotos e importes cuando se necesiten. Tras guardar, abrir el detalle como recorrido por validar. Seleccionar un servicio copia una plantilla; no importa datos personales de otra reparación.

**Prioridad:** propuesta para el diseño de V1, sin añadir un catálogo de diagnósticos.

### BEN-04. El trabajo como centro de operación móvil

**Publicado:** Orderry presenta su aplicación móvil como un lugar para actualizar trabajos, consultar antecedentes y comunicarse. Esto no acredita que todas sus funciones estén disponibles en cualquier plan. [Aplicación móvil](https://orderry.com/work-order-app-20197/).

**Adaptación:** reunir estado, materiales, fotos, pagos e historial en el detalle. Acciones contextuales «Cambiar estado», «Añadir foto» y «Preparar aviso». No obligar al operador a navegar entre módulos para una actualización sencilla.

**Prioridad:** diseño de V1; no implica copiar la navegación ni elegir ya una app nativa.

### BEN-05. Historial visible y significado explícito de privacidad

**Documentado:** Orderry muestra una secuencia de cambios, adjuntos y comunicaciones con fecha y actor. Distingue comentarios públicos y privados; en esa guía, «público» significa acceso de empleados, no publicación automática al cliente. [Historial de la orden](https://help.orderry.com/en/articles/9133904-the-work-order-event-feed).

**Adaptación:** historial operativo trazable y notas internas por defecto. Usar «Visible al cliente» solamente para contenido que se expone realmente al cliente. Las correcciones conservan rastro; no adoptar un significado de privacidad a partir del nombre de un control.

**Prioridad:** consolidar historial y límites de exposición de V1.

### BEN-06. Automatizaciones dirigidas por eventos

**Documentado:** Orderry describe notificaciones por cambios del trabajo, generación de enlaces y listas de materiales pendientes; también ofrece automatizaciones de inventario más avanzadas. [Automatizaciones oficiales](https://help.orderry.com/en/articles/15840832-orderry-automations-streamline-daily-workflows-easily).

**Adaptación:** cada automatización debe declarar evento, condiciones, acción y resultado. «Terminado» prepara un aviso; materiales pendientes generan una tarea interna. No adoptar compras, reservas de stock ni cierre financiero automáticos. Conservar la operación aunque falle un canal externo.

**Prioridad:** modelo de automatización V1; inventario y envío automático quedan fuera hasta su aprobación.

### BEN-07. Mensajes pendientes, horarios y cancelación

**Documentado:** la ayuda de Orderry permite diferir avisos, respetar horario de negocio y consultar o cancelar pendientes; la página consultada limita esa función a SMS de clientes. No se presume la misma capacidad en WhatsApp. [Notificaciones diferidas](https://help.orderry.com/en/articles/9134447-delayed-notifications/).

**Adaptación:** distinguir avisos pendientes, omitidos, fallidos y resultados confirmados cuando el canal los reporte. Permitir cancelar un pendiente y definir horarios si añadimos envíos automáticos. No marcar entrega por abrir WhatsApp.

**Prioridad:** preparar estados de comunicación en V1; programación externa es posterior.

### BEN-08. Página del cliente independiente del panel interno

**Documentado:** Orderry permite mostrar información del trabajo, archivos seleccionados y acciones de aprobación o pago en una página del cliente. [Contenido de la página](https://help.orderry.com/en/articles/14398571-what-the-public-page-for-estimates-and-work-orders-contains).

**Adaptación:** vista de consulta limitada, sin notas internas ni costos de compra. Diseñar acceso, revocación y caducidad antes de compartir enlaces reales. No copiar todos los datos que otro sistema decide mostrar. Aprobar presupuestos y pagar desde esa página son capacidades separadas.

**Prioridad:** consulta simple si se confirma para V1; aprobación y cobros en fases posteriores.

### BEN-09. IA como asistencia, no como requisito de cada acción

**Publicado:** Benli describe mensajes de seguimiento que redacta su IA y envía el operador. También presenta gestión de servicios, clientes y pagos. [Descripción para talleres](https://benli.ai/talleres-mecanicos/).

**Adaptación:** plantilla fija y texto manual como rutas base. Botones opcionales para organizar una nota o mejorar redacción, con revisión previa. No usar un agente ni generación de imágenes para comunicar datos ya guardados.

**Prioridad:** asistencia opcional después del guardado confiable; conservar límite de gasto y alternativa manual.

## 2. Propuesta propia de experiencia móvil

Esta organización es una recomendación para probar con el operador, no una reproducción verificada de las interfaces de los proveedores:

1. **Inicio:** pendientes accionables y acceso a «Nuevo trabajo». Cada pendiente indica motivo y siguiente acción.
2. **Trabajos:** lista de tarjetas con cliente, identificación del vehículo, servicio, estado y fecha prevista cuando exista. Filtros por estado; texto además de color.
3. **Nuevo trabajo:** cliente, servicio/descripción e identificación mínima; detalles opcionales desplegables. Asistencia de texto sin perder el formulario.
4. **Detalle:** resumen y acciones principales, seguidos de materiales, pagos e historial; las secciones vacías no dominan la pantalla.
5. **Clientes y catálogo:** mantenimiento sencillo como destinos secundarios, sin interrumpir la captura.

No elegir un tablero horizontal como vista principal móvil solo porque un competidor lo ofrece. Probar listas primero. Controles cómodos para tocar, etiquetas visibles, texto escalable, errores junto a los campos y conservación de la captura ante fallos son criterios de nuestra propuesta.

## 3. Ficha mínima de cada automatización

Propuesta para completar en el diseño técnico, sin imponer ahora tablas o endpoints:

- **Evento:** qué ocurrió realmente y en qué negocio/trabajo.
- **Condiciones:** cuándo aplica, datos necesarios y cuándo no debe ejecutarse.
- **Acción:** tarea interna, preparación de mensaje o envío por un canal autorizado.
- **Revisión:** si necesita aprobación del operador y qué información puede salir.
- **Control de repetición:** identificación del evento y del efecto para evitar duplicados por reintentos.
- **Resultado:** distinguir preparado, pendiente, omitido, error y confirmación disponible.
- **Recuperación:** reintentos limitados y manuales. Si un proveedor dejó un resultado incierto, comprobar antes de repetir un posible envío.
- **Costo:** si usa IA o mensajería de pago y cómo se limita.

La fase asistida registra solo lo observable. Los avisos programados internos deben probarse con la app cerrada. La automatización nunca decide por sí sola un diagnóstico, precio, pago o compra.

## 4. Evolución candidata, no backlog aprobado

### Consolidar lo ya propuesto para V1

- Captura rápida y cliente en el mismo flujo.
- Servicios reutilizables con valores particulares por trabajo.
- Estados, materiales pendientes, pagos manuales e historial.
- Aviso final revisable, consulta limitada y recordatorios internos que se acuerden.
- Asistencia de IA opcional y presupuesto limitado.

Estos puntos siguen sujetos a las decisiones pendientes del alcance; no quedan aprobados por aparecer en un competidor.

### Después del primer piloto, si demuestra utilidad

- Vehículos/equipos guardados con historial de visitas.
- Presupuesto separado del trabajo y aprobación de una versión concreta por el cliente.
- Lista de compra derivada de faltantes, sin realizar compras automáticas.
- Comprobante de recepción generado desde los datos; QR opcional cuando exista una razón de uso.
- Exportación de datos antes de depender operativamente del sistema.
- Envío oficial de WhatsApp con costos, consentimiento y resultados del canal validados.

### Expansión posterior

- Existencias, movimientos y reservas de inventario.
- Citas y capacidad de atención, si el giro lo necesita.
- Recordatorios de mantenimiento definidos por el operador, no diagnósticos inferidos por IA.
- Encuestas, reportes, varios operadores y un segundo giro validado.
- Offline y sincronización si la conectividad lo requiere; reevaluar antes si el piloto revela que es indispensable.

## 5. Qué no trasladar del mercado por costumbre

- Un formulario largo lleno de datos obligatorios que el taller no utiliza.
- Todos los módulos de un ERP, personalizadores o agentes de IA desde el primer piloto.
- Copiar una reparación anterior completa cuando solo se necesita reutilizar un servicio.
- Confundir terminado, entregado, aprobado, pagado y notificado.
- Declarar un mensaje entregado sin confirmación del canal.
- Suponer que una captura de pantalla prueba permisos o aislamiento.
- Adoptar como hechos las promesas comerciales de ahorro, ventas o ausencia de disputas.

## 6. Siguiente decisión

Revisar BEN-01 a BEN-09 contra el alcance y el proceso real del taller. Elegir qué consolida V1 y qué sigue como candidato. Después preparar un esquema de pantallas y escenarios de aceptación propios, sin aumentar el alcance silenciosamente.

Un cambio aceptado se registra en la fuente funcional; este benchmark conserva evidencia e hipótesis, no reemplaza las especificaciones.
