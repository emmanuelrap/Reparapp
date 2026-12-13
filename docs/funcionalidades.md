# Funcionalidades actuales y propuestas futuras

**Decisión vigente:** las funciones actuales son suficientes para esta versión. Ahora se mejora su diseño, claridad, estabilidad y pruebas; las sugerencias de este documento no autorizan ampliar el producto.

Esta es una guía rápida, no otra especificación. Las reglas viven en los contratos enlazados; la implementación y evidencia en el [plan técnico](implementation-plan.md). Que una función exista no significa que todos sus errores, dispositivos y estados estén verificados.

## 1. Qué hace hoy la app

Orientada a **reparación y mantenimiento** de vehículos, celulares, dispositivos, equipos y artículos. El giro adapta la terminología; no convierte la app en un sistema universal para clínicas o cualquier actividad.

| Área | Funciones existentes | Límite importante / fuente |
| --- | --- | --- |
| Cuenta y acceso | Registro del propietario, inicio/cierre de sesión, confirmación de correo, reenvío y recuperación de contraseña. | El correo depende de configuración y entrega del proveedor. [Acceso](access-and-onboarding.md). |
| Configurar negocio | Nombre, giro, zona horaria y contacto; ajustes posteriores y plantillas. | No transforma fichas antiguas al cambiar el giro. [Personalización](repair-business-contract.md), [ajustes](business-settings-contract.md). |
| Equipo | Invitaciones, aceptación y administración del acceso de trabajadores por negocio. | Una persona puede ser propietaria en un negocio y trabajadora en otro; el rol no es global. [Acceso](access-and-onboarding.md). |
| Locales | Selección de negocio autorizado, consulta de cupos, creación/vinculación y cierre/reapertura reversibles. | Datos separados por local; operaciones administrativas sujetas a rol, cupo y condiciones. [Locales](subscriptions-contract.md). |
| Clientes y equipos | Fichas editables, búsqueda e historial; equipos asociados al cliente, selección propuesta y cambio entre sus equipos; foto identificativa. | Datos de contacto opcionales; no se presume propiedad legal. [Alcance](product-scope.md), [recepción](first-slice-contract.md). |
| Nuevo trabajo | Recepción mínima, cliente/equipo guardado o nuevo, motivo de ingreso, servicios solicitados y datos opcionales. Borrador recuperable y descarte. | Motivo reportado, diagnóstico y trabajo realizado son datos distintos. [Recepción](first-slice-contract.md). |
| Inicio y listado | Resumen de estados, trabajos por atender, búsqueda, filtros y resumen financiero por trabajo. | Sin conceptos o precios completos, el saldo no se presume cero. [Seguimiento](job-followup-contract.md), [pagos](job-payments-contract.md). |
| Avance | Recibido, En proceso, Detenido, Terminado, Entregado y Cancelado; avance ágil, motivos y fecha estimada manual, entrega efectiva e historial. | Pagado no es un estado del trabajo. [Seguimiento](job-followup-contract.md). |
| Servicios | Solicitados y realizados, alta/edición, selección o cambio desde catálogo, importes y condiciones particulares. | Editar un trabajo no cambia su plantilla. [Conceptos](job-items-contract.md). |
| Insumos y proveedores | Insumos del trabajo, precio al cliente/costo interno, procedencia, compra y catálogo reutilizable; proveedores/tiendas. | No es inventario de existencias ni gestión automática de compras. [Conceptos](job-items-contract.md). |
| Diagnóstico y notas | Diagnóstico separado de recepción, correcciones trazables y notas opcionales desplegables. | No sobrescribir silenciosamente el antecedente. [Seguimiento](job-followup-contract.md). |
| Presupuestos | Versiones, revisión, registro de aceptación/rechazo y cambios posteriores. | No equivalen a cobro ni ejecución del servicio. [Presupuestos](job-estimates-contract.md). |
| Pagos del trabajo | Anticipos/pagos, historial, saldo y anulación con motivo. | Registro de movimientos, no procesamiento bancario ni contabilidad fiscal. [Pagos](job-payments-contract.md). |
| Fotos y videos | Preparación, adjuntos, consulta y selección de evidencias para compartir. | Compresión/codecs y cámara requieren comprobar el dispositivo; no prometer igual resultado en todos. [Archivos](job-media-contract.md). |
| Garantías | Condiciones por servicio/pieza, fechas, antecedentes, reclamaciones, evaluación de cierre, intervenciones relacionadas y reemplazos. | La fecha no decide cobertura; cierre solo propietario, no aprueba garantías de terceros. [Garantías](warranty-claims-contract.md). |
| Avisos | Bandeja interna, pendientes, recordatorios con borrador recuperable, atención y posposición. | No son notificaciones push ni mensajes enviados al cliente. [Avisos](attention-inbox-contract.md). |
| Comunicación | Preparar mensajes y evidencias, compartir por canales disponibles, historial y aviso de terminación. | Abrir un canal no confirma envío ni entrega. [Comunicación](customer-communication-contract.md). |
| Consulta del cliente | Enlace privado temporal/revocable con información autorizada del trabajo. | No expone notas internas ni historial completo; requiere dirección accesible para uso externo. [Seguimiento privado](customer-tracking-contract.md). |
| Documentos y resumen | Documentos PDF, reportes por periodo, resumen del negocio y copia privada de registros. | La copia no restaura toda la base; no es un comprobante fiscal. [Documentos](customer-documents-contract.md), [recuperación](backup-recovery.md). |
| Suscripción | Pantallas de Personal, Negocio y Enterprise, periodos, vigencia, cupos y recorrido de activación simulado. Gratuito deshabilitado. | **No hay pago real.** Precios provisionales, Enterprise por cotización y simulación identificada. [Suscripción](subscriptions-contract.md). |

## 2. Qué falta terminar no es una función nueva

El pulido visual, accesibilidad, validaciones, recuperación ante fallos y comprobaciones con casos adecuados permanecen en [pendientes.md](pendientes.md). No se duplican aquí ni se dan por terminados.

- Conservar la captura ante errores y evitar duplicados al reintentar.
- Cerrar pruebas pendientes sin repetir las ya comprobadas por rutina.
- Distinguir implementación, prueba local y efecto real confirmado.
- No crear registros, modificar accesos o cobrar para suplir un caso que no está disponible dentro de los límites actuales.

## 3. Sugerencias para después — no aprobadas para implementar

| Propuesta | Valor esperado | Decisión necesaria antes de empezar |
| --- | --- | --- |
| Cobros reales de suscripción | Comercializar planes sin activación simulada. | Proveedor, costos, aprobación autenticada, conciliación, cancelaciones y condiciones comerciales. [Contrato](subscriptions-contract.md). |
| Mensajes automáticos | Avisar al cliente sin tener la app abierta. | Canal/proveedor, consentimiento, costos, plantillas, cola, reintentos y confirmación de entrega. [Integración pendiente](automatic-messaging-contract.md). |
| Notificaciones push | Avisar al personal fuera de la app. | Eventos útiles, permisos, privacidad y servicio de entrega; no sustituir bandeja interna. |
| Enterprise dedicado | Adaptaciones y aislamiento acordados para un cliente. | Cotización, soporte, mantenimiento y despliegue/base separados cuando se justifique; no prometerlo incluido. |
| Agenda y citas | Planificar recepciones y capacidad de atención. | Validar demanda, horarios y reglas; hoy no forman parte del núcleo. |
| Inventario y compras | Controlar existencias y reposición. | Confirmar necesidad y costo de operación; hoy se registran insumos usados, no stock. |
| Indicadores avanzados | Analizar productividad, costos y tendencias entre locales. | Definir métricas y accesos; no confundir costos registrados con contabilidad completa. |
| Integración fiscal/contable | Evitar captura duplicada en otro sistema. | País, proveedor y obligaciones; no ofrecer facturación fiscal actual. |
| Asistencia de IA | Ayudar a redactar o preparar capturas para revisión. | Beneficio probado, privacidad y presupuesto; nunca aprobación automática de diagnóstico/garantía. |

No se priorizan ni agregan estas propuestas a la cola de implementación automáticamente. Primero estabilizar la versión actual; después elegir una propuesta y delimitarla con el propietario.

## 4. Dónde ver cada cosa

- **Esta guía:** funciones actuales y posibilidades futuras.
- **[Pendientes](pendientes.md):** comprobaciones y correcciones por cerrar, con `[x]` solo cuando hay evidencia.
- **[Índice de documentación](README.md):** acceso rápido a guías y contratos.
- **[Plan técnico](implementation-plan.md):** implementación y resultados de cada corte.
