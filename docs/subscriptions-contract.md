# Planes y suscripciones

**Estado:** oferta inicial acordada; primer corte de activación con cobro simulado preparado localmente. No hay pasarela ni cobros reales. Precios provisionales autorizados para desarrollo; almacenamiento, funciones por plan y condiciones de contratación pendientes. La evidencia y aplicación remota de cada corte viven en el [plan técnico](implementation-plan.md).

## 1. Oferta acordada

| Plan | Locales incluidos | Personas incluidas | Contratación |
| --- | --- | --- | --- |
| Personal | 1 | Solo el propietario | Precios provisionales, sección 1.1 |
| Negocio | Hasta 3 de la misma empresa | Propietario y hasta 5 trabajadores activos por local | Precios provisionales, sección 1.1 |
| Enterprise | Según propuesta aceptada | Según propuesta aceptada, con límites por local | Cotización directa |
| Gratuito | Pendiente | Pendiente | Deshabilitado para nuevas contrataciones |

Personal no significa gratuito. Enterprise no significa ilimitado. La cuenta identifica a una persona; no es una suscripción individual por empleado. No habilitar selección, asignación automática o contratación del Gratuito mientras permanezca deshabilitado.

### 1.1. Periodos y precios provisionales

| Plan | 1 mes | 3 meses | 1 año |
| --- | ---: | ---: | ---: |
| Personal | $299 MXN | $799 MXN | $2,999 MXN |
| Negocio | $599 MXN | $1,599 MXN | $5,999 MXN |

Son totales por periodo, no mensualidades dentro de un compromiso anual. El usuario autorizó estimaciones para desarrollar el recorrido; no constituyen una oferta comercial final ni incluyen una definición fiscal. No hay renovación automática. El catálogo versionado del servidor es autoridad para importe y moneda; el cliente confirma la versión y el total mostrado, no impone un precio.

### 1.2. Activación provisional y recuperación

Inicio/Trabajos → **Mi suscripción**, solo propietario, muestra plan/vigencia y permite Personal o Negocio durante 1, 3 o 12 meses. Enterprise queda por cotización y Gratuito no es contratable.

**Pagar y activar plan** muestra primero el importe y avisa que no se cobra dinero. El servidor guarda suscripción, vigencia e intención/recibo en una transacción. **Operación correcta** corresponde a un recibo confirmado; el texto identifica **pago simulado**, sin cargo. No se crean comprobantes bancarios ni pagos de reparaciones. La instalación SQL33 habilita explícitamente esta simulación; el servidor puede deshabilitar nuevas activaciones, sin impedir reconciliar recibos ya comprometidos. Antes de publicación comercial debe deshabilitarse; una bandera visual no sustituye este control. La [plantilla de cierre comercial](../sql/templates/deshabilitar_simulacion_suscripciones.sql) se ejecuta solo sobre el destino autorizado: bloquea temporalmente la tabla de configuración, verifica el valor apagado y no activa una pasarela ni modifica recibos.

La intención local se conserva por actor/local antes del envío. Una respuesta perdida mantiene plan, periodo, versión, importe y clave; comprobarla no suma otro periodo. La limpieza local fallida permite finalizar la confirmación sin volver a activar. Liberar el intento local requiere decisión explícita y no revierte efectos remotos; se vuelve a consultar antes de otro intento. No se almacenan tarjetas, secretos o contraseñas.

Los periodos son meses calendario en UTC, con ajuste de fin de mes, mostrados en la zona del local. Una renovación del mismo plan suma desde el vencimiento si sigue vigente, o desde el momento actual si ya venció; conserva el inicio de la vigencia existente. No admite cambiar plan vigente con una prorrata inventada. El `TODO(subscription-provider)` delimita creación de orden/precio, transacción externa, espera de aprobación autenticada y reconciliación; no acepta un `paid=true` del cliente ni promueve recibos simulados a cobros aprobados.

La primera activación crea una empresa contratante y vincula únicamente el local elegido. La gestión posterior de locales y cupos se describe abajo; no agrupa automáticamente otros negocios. El proveedor real, las cotizaciones y una política completa de vencimiento siguen pendientes.

### 1.3. Mis locales y cupos del equipo

Inicio/Trabajos → **Mis locales**, solo propietario, muestra locales utilizados/disponibles, vigencia y trabajadores activos por local. Crear un local registra el negocio, la membresía de propietario y su vínculo comercial en una sola transacción. Nombre, giro y zona horaria son propios del local; contacto y catálogos se completan dentro de él. Los clientes, trabajos, archivos y catálogos no se comparten ni se copian automáticamente.

Vincular un negocio existente exige ser propietario activo de ambos y titular de la suscripción, confirmar que es de la misma empresa, que no tenga otra suscripción ni otro copropietario activo y que su equipo quepa en el plan. No hay traslado automático, desvinculación, transferencia de titularidad ni eliminación de locales. SQL35 agrega cierre reversible, no una baja definitiva.

El servidor aplica el cupo al crear/vincular un local y al aceptar o reactivar un trabajador. Una invitación pendiente no reserva lugar; si se llenó el equipo, la aceptación se rechaza sin consumir la invitación. Retirar acceso libera el lugar, sin borrar antecedentes. Las solicitudes de local conservan intención y recibo: reintentar después de una respuesta perdida no crea otro local, aunque ya se haya llenado el cupo.

Al vencer se impide ampliar locales o activar trabajadores nuevos. Las lecturas, trabajos y accesos actuales se conservan; no se impone silenciosamente una política completa de suspensión o retención. Los negocios todavía no vinculados mantienen su comportamiento anterior. **Equipo del negocio** muestra consumo y explica estas condiciones.

Una cuenta puede ser propietaria de su empresa y operadora en otro negocio que la invite. El rol depende de la membresía del local seleccionado; ser propietario en otro lugar o pagar un plan no concede administración ni acceso cruzado.

### Cierre y reapertura reversibles

En **Mis locales**, el titular administra abiertos y cerrados desde otro local donde mantenga acceso como propietario. No se permite cerrar el local seleccionado ni dejar la empresa sin un acceso administrativo. Cerrar exige resolver todos los trabajos que no estén entregados/cancelados y las reclamaciones recibidas/en revisión; también se rechaza un copropietario activo distinto del titular.

| Acción | Cupo y datos | Accesos |
| --- | --- | --- |
| Cerrar | Libera un lugar; conserva negocio, trabajos, clientes, archivos e historial. Permitido aunque el plan haya vencido. | Retira todas las membresías activas y revoca invitaciones pendientes/aceptadas del local. |
| Reabrir | Requiere plan vigente y lugar disponible; mantiene el mismo local y datos. | Reactiva únicamente al propietario titular. Los trabajadores necesitan una nueva invitación; no se recuperan accesos antiguos automáticamente. |

La confirmación identifica el local y el efecto sobre accesos. Cada solicitud usa versión del local e intención recuperable: una respuesta perdida se reconcilia con su recibo, sin repetir el cambio ni ocupar otro lugar. El recibo es histórico, no prueba que el local siga actualmente abierto/cerrado; la consulta vigente es autoridad. Una versión antigua se rechaza y requiere consultar nuevamente.

Los cupos y renovaciones cuentan solo locales abiertos; no se borran los vínculos de los cerrados. La consulta administrativa muestra sus nombres/estado, no concede acceso a sus expedientes mientras estén cerrados. Escrituras de trabajos y reclamaciones se serializan con el cierre para evitar que una solicitud ya autorizada guarde después del cierre. No se ofrece transferencia, cierre del último local, borrado definitivo ni exportación de un local cerrado sin reapertura.

### Personas y locales

- Un trabajador con acceso a dos locales ocupa un lugar en cada local, aunque use una sola cuenta.
- El propietario no consume uno de los cinco lugares de trabajador.
- Invitaciones pendientes no consumen lugares activos; su límite independiente todavía debe definirse.
- Aceptar una invitación o reactivar un trabajador debe comprobar el cupo disponible en ese momento; crear el enlace no reserva capacidad.
- Elegir un local solo permite consultar u operar si existe membresía activa para ese local. Pagar una suscripción nunca concede por sí solo un rol.
- Varios negocios independientes del mismo propietario no se agrupan automáticamente en una sola suscripción. La empresa contratante y sus locales deben identificarse explícitamente.

## 2. Enterprise e implementación presencial

La cotización recoge locales, trabajadores por local, volumen esperado de trabajos, archivos, soporte y necesidades especiales. Distingue suscripción recurrente, implementación/capacitación, tableta opcional y personalizaciones con alcance y aceptación propios.

Proyecto Supabase dedicado y publicación independiente son opciones cotizadas, no inclusiones obligatorias. Separar datos no sustituye permisos, respaldos o pruebas; una base dedicada por sí sola no permite publicar cambios exclusivos de interfaz.

Preferir un núcleo común con configuración antes que copias divergentes del producto. Las personalizaciones no son ilimitadas. Implementación presencial no implica funcionamiento sin internet, cesión del código o alojamiento de por vida.

## 3. Modelo técnico y ampliaciones

### Empresa contratante, locales y suscripción

El dominio actual utiliza `businesses` como frontera de datos y `business_members` como pertenencia por negocio. La identidad ya puede seleccionar varios negocios autorizados; eso no acredita una empresa con sucursales ni facturación agrupada. El alta actual crea un negocio inicial, no un grupo comercial.

La empresa contratante agrupa explícitamente locales y es titular de una suscripción. Cada `business_id` conserva su frontera operativa: no se fusionan clientes, archivos, catálogos ni historiales. La pertenencia al grupo no otorga membresías en sus locales.

La incorporación de registros existentes requiere vínculo verificado y autorización del propietario; nunca agrupar solo por correo, nombre o coincidencia de propietario. La migración inicial debe preservar cuentas, accesos y operaciones existentes, sin asignar cargos ni restringirlos retroactivamente.

### Catálogo y condiciones

- Separar identificador del plan, versión de condiciones, precio/ciclo y capacidades. No fijar permisos con comparaciones del nombre comercial.
- Conservar las condiciones contratadas y su vigencia. Editar una oferta no cambia silenciosamente suscripciones anteriores.
- Enterprise conserva los límites particulares aceptados; nunca usar un valor nulo como capacidad infinita implícita.
- La disponibilidad comercial de un plan y el estado de una suscripción son conceptos independientes.

### Cumplimiento de límites

El servidor comprueba cupos en la transacción que agrega un local o activa una membresía. Dos aceptaciones concurrentes para el último lugar deben producir como máximo una activación. Los reintentos conservan clave y recibo; un fallo de respuesta no libera ni duplica capacidad por suposición.

El cliente muestra consumo y motivo de bloqueo, pero no es autoridad. Retirar acceso no borra antecedentes. Bajar de plan no elimina locales, trabajadores ni archivos automáticamente; la política de excedentes y las operaciones permitidas se definen antes de aplicar restricciones.

### Cobros y administración

Separar los pagos por usar la app de los movimientos de pago de reparaciones. El proveedor de cobros sigue pendiente. No guardar tarjetas ni secretos de servidor en Expo.

Proponer una vista del propietario para consultar plan, capacidad, vigencia y renovación, y una administración comercial separada para cotizaciones y contratos presenciales. Un propietario de negocio no puede asignarse Enterprise, extender vigencia ni registrar su propio pago como confirmación comercial.

La confirmación de cobro proviene del servidor/proveedor, no del regreso del navegador. Los eventos necesitan autenticidad, deduplicación y reconciliación. Estados de cobro, vigencia y autorización de acceso no deben reducirse a un único booleano.

## 4. Decisiones pendientes antes de activar contratación

1. Precios comerciales finales, impuestos aplicables, renovación y condiciones de contratación. Periodos de desarrollo: 1, 3 y 12 meses, MXN.
2. Funciones de cada plan, capacidad de trabajos y almacenamiento; política de videos y mensajes externos.
3. Prueba por invitación: cupos, duración y tratamiento al terminar. No asumir gratuito abierto.
4. Renovación, cancelación, cambios de plan, gracia y excedentes; consulta/exportación y retención al vencer.
5. Empresa/local: transferencias de titularidad y desvinculación; cierre reversible definido en la sección 1.3; creación e incorporación explícita definidas en sección 1.3.
6. Proveedor/cuenta de cobros y host de backend/webhooks; identidad autorizada de administración comercial.
7. Enterprise: titularidad de infraestructura, mantenimiento, respaldos, actualizaciones y alcance de soporte.

No se promete sostenibilidad del alojamiento gratuito sin medir consumo. Cuotas de infraestructura compartidas no se multiplican por crear planes o negocios.

### 4.1. Propuesta para el piloto comercial (pendiente de aprobación)

- **Oferta:** periodos prepagados de 1, 3 o 12 meses, sin renovación automática en el piloto. Mantener únicamente Personal y Negocio en autoservicio cuando se habilite el cobro real. Usar sus precios actuales solo en pruebas; antes de vender, aprobar el total final de cada periodo y su tratamiento fiscal.
- **Capacidad:** conservar los cupos de locales y trabajadores ya acordados. No anunciar trabajos, videos ni almacenamiento ilimitados. Medir el piloto y cruzar [los agregados registrados](../sql/templates/medir_capacidad_piloto.sql) con almacenamiento, transferencia y procesamiento del proveedor antes de fijar cuotas.
- **Soporte:** proponer un solo contacto publicado para acceso, pagos y fallos; acordar quién lo atiende y en qué horario antes de ofrecer tiempos de respuesta. No prometer atención permanente. Separar capacitación, instalación y personalización de la cuota recurrente.
- **Enterprise:** cotización caso por caso con cupos, responsable de operación, alcance de cambios y, si aplica, infraestructura separada. Acordar quién paga y administra hosting, datos y respaldos, y cómo se entregan los datos al finalizar. No ofrecer aislamiento solo por el nombre del plan.

Para aprobar el piloto, confirmar precios y condiciones, límites medidos y responsable/canal de soporte. No publicar esta sección como oferta.

## 5. Cortes y aceptación propuesta

1. **Oferta y diseño:** este contrato; revisar agrupación comercial antes de modificar esquema.
2. **Empresa/local:** vínculo explícito, creación recuperable y membresías conservadas; acceso cruzado rechazado y sin reasignar datos existentes.
3. **Plan/capacidades:** catálogo versionado, consulta privada y cumplimiento transaccional; Personal sin trabajador, Negocio rechaza cuarto local y sexto trabajador por local, Enterprise aplica cotización, Gratuito no contratable. Probar carrera por último cupo y replay tras pérdida de respuesta.
4. **Administración comercial:** asignación autorizada y auditada, cotización/vigencia y estados recuperables; operador/propietario ordinario no puede otorgarse capacidad.
5. **Cobros:** proveedor real en pruebas, eventos repetidos/desordenados y pago fallido; no activar por redirección ni bloquear por evento obsoleto. Cobros reales y despliegue requieren su autorización específica.

### 5.1. Criterios de aceptación para el primer cobro en sandbox

Propuesta de verificación, no integración existente. El primer corte cubre una orden por un periodo fijo; no presupone renovación automática ni define cancelación o reembolsos comerciales. Usar cuenta, catálogo y credenciales exclusivamente de prueba y un negocio ficticio aislado.

| Escenario | Resultado que debe quedar en servidor |
| --- | --- |
| Crear orden y reintentar la misma solicitud tras perder la respuesta | Una orden para el mismo negocio, plan, moneda y total del catálogo; el reintento no duplica la orden. |
| Volver del checkout o recibir confirmación pendiente | Ninguna vigencia nueva hasta reconciliar la aprobación autenticada del proveedor. |
| Aprobar con moneda, importe o referencia distintos | No activar; dejar discrepancia visible para reconciliación, sin registrar un cobro aprobado para esa orden. |
| Aprobación válida y avisos duplicados o simultáneos | Una sola activación y una sola extensión de vigencia, con la orden y el evento correlacionados. |
| Aviso de pendiente o rechazo recibido después de la aprobación | El evento obsoleto no revierte ni extiende la vigencia. Reembolso o disputa requieren su propio contrato. |
| Rechazo definitivo sin aprobación previa | Sin vigencia nueva; no bloquear una suscripción anterior vigente. |
| Recepción de un aviso no autenticado o de otro entorno | Sin cambios en orden, cobro ni vigencia. |

Para acreditar el corte, guardar evidencia de la orden de prueba, el estado consultado en el proveedor y las lecturas de vigencia antes/después, sin incluir secretos ni datos de tarjeta. Un retorno del navegador, un mock local o la plantilla de cierre de simulación no acreditan el sandbox.

No presentar uno de estos cortes como implementado por existir este documento.
