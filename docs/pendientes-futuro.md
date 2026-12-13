# Pendientes: Planes y operación futura

[← Volver al índice de pendientes](pendientes.md). Se conservan las casillas y salvedades; los bloques que abarcan varios módulos permanecen juntos.

## 2. Suscripciones reales — implementación y decisiones pendientes


**Hoy:** contratación y renovación con pago simulado, sin cargo real. Personal/Negocio, cupos y gestión de locales implementados; Enterprise por cotización y Gratuito deshabilitado.

- [ ] S01 — Elegir proveedor/cuenta de cobros y entorno de pruebas.
- [ ] S02 — Integrar orden, transacción, aprobación segura y reconciliación; no activar por una redirección o por lo que diga el cliente.
- [ ] S03 — Manejar pago pendiente/rechazado y eventos repetidos o desordenados del proveedor.
- [ ] S04 — Definir e implementar cambios de plan, cancelación, gracia, vencimiento y excedentes. La renovación actual no equivale a renovación automática.
- [ ] S05 — Cerrar precios comerciales, condiciones e impuestos aplicables; los precios actuales son provisionales.
- [ ] S06 — Definir límites de trabajos, almacenamiento, videos y mensajes por plan, y condiciones de pruebas por invitación.
- [ ] S07 — Implementar administración comercial autorizada para cotizaciones, límites particulares, vigencia y contratos Enterprise.
- [x] Plantilla local de cierre de simulación: el ensayo de suscripciones la ejecuta dos veces y comprueba lectura apagada, rechazo de checkout nuevo y recuperación del recibo histórico. 14 comprobaciones aprobadas. No aplicada en Supabase.
- [ ] S08 — Deshabilitar la simulación en servidor antes de comercializar; comprobar que no permite activaciones ficticias.
- [ ] S09 — Definir soporte, mantenimiento, respaldos y alcance de infraestructura/personalizaciones Enterprise.

Fuente: [planes y suscripciones](subscriptions-contract.md).

## 3. Mensajes y notificaciones automáticas — no implementados


**Hoy:** avisos internos y preparación manual de mensajes con historial. Abrir WhatsApp no confirma envío ni entrega.

- [ ] N01 — Elegir canal/proveedor, remitente, costos y límites, con consentimiento del cliente.
- [ ] N02 — Permitir configurar eventos y plantillas por negocio; sin envío automático por defecto.
- [ ] N03 — Implementar cola persistente y procesamiento en servidor aunque la app esté cerrada.
- [ ] N04 — Implementar reintentos controlados, deduplicación y recuperación ante respuesta incierta.
- [ ] N05 — Reconciliar estados aceptado/enviado/entregado/fallido mediante notificaciones autenticadas del proveedor.
- [ ] N06 — Probar destinatarios y contenido autorizado; excluir notas y datos internos.

Fuentes: [mensajes automáticos](automatic-messaging-contract.md), [comunicación manual](customer-communication-contract.md), [avisos internos](attention-inbox-contract.md).

## 5. Antes de operar comercialmente con datos reales


- [x] Exportación web local demo: se generó la SPA Expo sin cargar credenciales locales; Edge a 320 px abrió el formulario por teclado desde la raíz y desde una ruta con fallback. Sin errores de JavaScript ni solicitudes externas. [Prueba](../.atl/web-export-demo-20261118/verify.mjs). No acredita HTTPS público ni Supabase.
- [x] Exportación web Expo en modo Supabase con configuración ficticia: Edge abrió Invitación y Recuperación por teclado desde raíz y fallback a 320 px, sin errores JS ni solicitudes externas. [Prueba](../.atl/web-export-connected-20261118/verify.mjs). No publicar este paquete ni confundirlo con autenticación real.
- [x] P01 — [Versión de pruebas en HTTPS](https://meek-chimera-576926.netlify.app/): Netlify sirvió el mismo bundle que la exportación local (SHA-256 idéntico), con respuesta 200 desde raíz y fallback.
- [x] Prueba publicada de acceso (18/11): propietario y operador QA iniciaron sesión en contextos separados de Edge a 390 px, eligieron el taller de prueba cuando correspondía y abrieron el listado. No se hicieron cambios de trabajos, datos o configuración. No acredita correos ni enlaces compartidos.
- [x] Retorno de confirmación vencida simulado en Netlify: Edge anónimo a 320 × 568 mostró el aviso, limpió el fragmento y no mostró el detalle técnico ni un éxito falso. No acredita emisión, entrega ni confirmación de un correo real.
- [x] Solicitud de recuperación desde Netlify (18/11): un único POST a Auth para el buzón autorizado devolvió 200; la interfaz avanzó a Validar código. Entrega al buzón, cambio de contraseña y nuevo acceso aún no acreditados. No se guardaron dirección, código ni contraseña en esta evidencia.
- [x] Entrega del correo de recuperación (18/11): captura del titular mostró el asunto «Recupera tu acceso» en la bandeja Principal. Se recomendó solicitar un código nuevo desde la misma sesión en que se validará. No se registró ni se usó ningún código. Por decisión del usuario se omiten la validación del código, el cambio de contraseña y el inicio posterior en este ciclo. Se acepta la entrega como suficiente para esta prueba; esos pasos no fueron ejecutados ni verificados en Netlify.
- [x] Registro de alias QA desde Netlify: el titular confirmó recepción y apertura del enlace; el retorno fue a localhost. El inicio de sesión posterior desde una invitación en Netlify confirmó que la cuenta estaba habilitada. Por indicación del usuario se difiere publicar y comprobar el ajuste del retorno a Netlify; el paquete está preparado, no publicado y no se cambió Site URL.
- [x] Confirmación real con retorno a Netlify: se agregó solo la raíz HTTPS del sitio a Redirect URLs; Site URL quedó intacta. Supabase aceptó el registro QA con retorno explícito y la captura del titular mostró el host publicado y «Correo confirmado». No se conserva el enlace de confirmación ni se realizó otro cambio de contraseña.
- [ ] P02 — Configurar URL pública, retornos de acceso y enlaces externos; verificar confirmación/recuperación en el host publicado.
- [x] Seguimiento negativo en Netlify (18/11): sesión anónima nueva, Edge 320 × 568, token aleatorio de formato válido. Mostró aviso de enlace no disponible, limpió el fragmento y no mostró fecha estimada. Sin crear ni revocar enlaces; no acredita la rama válida o revocada.
- [x] Seguimiento válido y revocado en HTTPS (18/11): recepción nueva ficticia QA Netlify 1795024176005, creada una vez; sin teléfono ni contacto real. Propietario creó enlace con cero vigentes previos; Edge 320 × 568 sin sesión mostró equipo, entrega y presupuesto sin nombre de cliente y limpió el fragmento. Revocación dejó cero vigentes; un segundo contexto anónimo recibió aviso sin fecha ni datos. Sin difundir el enlace; se conserva el trabajo ficticio. No acredita otro dispositivo físico ni invitaciones.
- [x] Invitación en Netlify (18/11): propietario del taller de prueba creó una invitación ficticia qa-netlify-1795024322178@example.invalid, abrió el enlace en Edge anónimo a 320 × 568, observó la pantalla Acceso a tu cuenta y comprobó limpieza del fragmento. Revocó la invitación propia; el historial dejó de ofrecer revocar ese registro. Sin aceptar, enviar, cambiar membresías ni guardar el enlace en evidencia. No acredita aceptación ni rechazo al intentar aceptar tras revocación.
- [x] Operador QA en Netlify, Edge 320 × 568: el menú no ofrece Equipo del negocio; el detalle ficticio abre Documentos para el cliente pero no presenta Administrar enlace privado. Sin mutaciones y sin invocar RPC de escritura. Acredita la interfaz por rol, no una nueva auditoría de backend.
- [x] Aceptación de invitación en Netlify: alias QA en sesión separada aceptó como operador, abrió Inicio del taller ficticio y el propietario retiró el acceso desde Equipo. El primer intento no llegó a aceptar y se revocó. Sin difusión de enlaces ni cambios a otras membresías.
- [ ] P03 — Probar invitación y seguimiento privado desde otro dispositivo, sin depender de localhost; comprobar revocación y privacidad.
- [x] Ensayo local de restauración de recepción: copia PGlite importada en una instancia nueva; un trabajo, un cliente, un vínculo y un recibo reconciliados. Reintento sin duplicado y permisos conservados para propietario, identidad ajena y anon. [Prueba](../.atl/backup-restore-local-20261118/run.mjs). Sin datos reales; no cubre la infraestructura de Supabase, Storage o configuración.
- [x] Ensayo local de restauración de multimedia: PGlite restauró las tablas y políticas reales del módulo sobre un modelo de Storage; una copia separada de bytes ficticios coincidió en ruta, tamaño y SHA-256. Bucket privado, lectura de miembros, exclusión anónima y reintento de finalización sin duplicado. [Prueba](../.atl/backup-media-restore-20261118/run.mjs). No ejecuta el servicio Storage ni restaura el proyecto Supabase activo.
- [x] Restauración integral del ensayo ficticio en dos Supabase locales con Auth y Storage reales: catálogo, roles, configuración, bytes y permisos reconciliados; acceso por identidad y reintentos sin duplicados comprobados. [Evidencia y límites](backup-recovery.md#ensayo-con-dos-supabase-locales). El gate de infraestructura hospedada permanece abierto.
- [ ] P04 — Preparar respaldo integral de datos, permisos, funciones, configuración y archivos; probar restauración en entorno aislado.
- [x] Inventario inicial de cabeceras públicas en Netlify (18/11): la raíz respondió con HSTS, sin Referrer-Policy, X-Content-Type-Options, X-Frame-Options ni Content-Security-Policy explícitas. Solo GET público; no prueba límites de abuso ni implica por sí solo un fallo explotable. Evaluar cabeceras en un futuro paquete y revalidar rutas públicas.
- [x] Lectura defensiva inicial: acceso y correos interpretan HTTP 429; la espera de reenvío en pantalla no es una cuota de servidor. El portal consulta un hash único, expiración y revocación; SQL32 no define una cuota de solicitudes del RPC público. Falta revisar controles efectivos del hospedaje y política de registros; no se indujeron errores ni se hicieron pruebas de carga.
- [x] Panel hospedado, solo lectura (18/11): Auth muestra alta/acceso y verificación a 30 solicitudes/5 min por IP, refrescos a 150/5 min e intervalo SMTP de 60 s por usuario cuando aplica. No se editó configuración ni se leyó contenido de registros. No acredita limitación del RPC de seguimiento.
- [x] Tratamiento de errores del cliente: 28 casos locales aprobaron, incluidos 429, fallos del proveedor saneados, recuperación sin enumeración, limpieza de credenciales en URL y confirmación sin falso éxito. No acredita contenido ni retención de registros hospedados.
- [ ] P05 — Revisar límites de abuso de superficies públicas, registro seguro de errores y seguimiento de fallos.
- [x] Preparar [medición agregada del piloto](../sql/templates/medir_capacidad_piloto.sql): consulta de solo lectura validada [en fixture local](../.atl/capacidad-piloto-20261118/run.mjs), sin identificadores ni textos y con rechazo de resultados parciales por RLS. Los bytes registrados no sustituyen el almacenamiento/transferencia que reporta el proveedor y las preparaciones no son envíos. Falta ejecutar sobre un destino autorizado y contrastar facturación/consumo.
- [x] Línea base del panel (18/11): en la organización Free, Usage mostró egress no cacheado de 0.006 GB sobre 5 GB y almacenamiento de 0 sobre 1 GB (valor mostrado, sujeto a redondeo/rezago). La organización aloja más de un proyecto: no atribuir esos totales a Trabajos ni usar para fijar cuotas.
- [x] Observabilidad de Trabajos, 18/11 (24 h): CPU 2 %, memoria 52 %, disco 13 %, pico de conexiones 10/60. Informe Storage mostró 0 MB y sin datos de transferencia del periodo; puede tener rezago, y la facturación de transferencia se consulta a nivel organización. Lectura puntual, no prueba de carga ni base suficiente para fijar cuotas. Sin consultar registros personales.
- [x] Medición de Trabajos hospedado en transacción de solo lectura (18/11): 1 trabajo y 4 preparaciones de mensajes en 30 días; inventario registrado de 1 foto (5030 bytes), 0 videos, 0 bytes pendientes y 0 bytes listos registrados en altas de los últimos 30 días. Son metadatos, no bytes facturados ni mensajes enviados. No se mostraron filas identificables o textos ni se modificaron datos de la app.
- [ ] P06 — Medir consumo de almacenamiento, transferencia y procesamiento; comprobar costos antes de prometer capacidad o alojamiento gratuito.
- [ ] P07 — Definir privacidad, términos, soporte y condiciones comerciales.
- [ ] P08 — Ejecutar pruebas de aceptación sobre la versión publicada con cuentas de prueba y sin cobros/envíos a terceros.

Fuentes: [publicación](web-publication.md), [respaldo y recuperación](backup-recovery.md), [correos de acceso](auth-email-setup.md), [seguimiento privado](customer-tracking-contract.md).

## 6. Ampliaciones sin prioridad inmediata


No bloquean el diseño ni se prometen como incluidas en esta etapa:

- [ ] A01 — Definir si se necesita transferencia de titularidad o desvinculación de locales y sus condiciones antes de implementarlas. No confundirlas con el cierre reversible ya disponible.

Fuente: [suscripciones](subscriptions-contract.md). No habilitar Gratuito ni nuevas especializaciones por inferencia.

