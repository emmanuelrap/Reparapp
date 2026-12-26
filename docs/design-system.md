# Sistema visual — Taller

Sistema **A, claro**, dirección «Taller moderno» (diciembre 2026): azul de trabajo como color principal, barra de navegación tinta y naranja para lo que requiere atención. Sustituye la paleta petróleo anterior sin cambiar componentes, datos ni flujos. Aplicado a las pantallas de Inicio, Trabajos y Detalle; el resto de la app hereda tokens, superficies y estados. No equivale a un rediseño terminado de cada pantalla.

El PDF mantiene su contrato de impresión fijo, independiente del tema de pantalla. Ajusta títulos al ancho y reserva su altura antes del cuerpo en cada página. Conserva palabras completas al envolver; solo divide por carácter una referencia sin espacios que excede el ancho. No reducir fuentes ni truncar datos para hacerlos caber. Conserva acentos admitidos, paginación y rechazo explícito de caracteres no soportados.

La captura de un archivo muestra primero estado local y vista previa; después clasificación, descripción opcional, datos de preparación y guardado. La consulta de un adjunto remoto conserva su aviso temporal y cierre. Cancelar descarte conserva archivo y texto; confirmar retira solo la captura de la app y devuelve foco al encabezado persistente. No confundir preparación local con carga confirmada ni prometer compresión de video en web.

## Fuente única

- `apps/mobile/src/theme/tokens.ts`: paleta semántica, espaciado, radios, medidas, tipografía y presentación de estados.
- `apps/mobile/src/theme/index.ts`: adapta esos valores a Paper y React Navigation, conservando sus esquemas completos y fuentes de plataforma.
- Los proveedores de demo, acceso público y negocio usan los mismos adaptadores. El aspecto no depende del modo oscuro del sistema.

La barra de navegación usa tinta (`header`) con texto blanco en todas las pilas y barra de estado clara; superficies blancas con sombra suave común (`depth`) sobre fondo gris azulado, azul claro para contexto, títulos de 26/22/18 con peso fuerte, cuerpo de 16/24 y etiquetas de acción de 15/20. La barra comparte `navigationHeader`; no se cambia el color general de tarjetas, diálogos ni del tema de navegación para lograrla. Los objetivos táctiles de 48 se conservan. En Recepción, destacar los pasos sin desplegar campos opcionales; en Detalle, apilar las acciones principales de seguimiento en móvil.

## Valores y uso

| Rol | Valor | Uso |
| --- | --- | --- |
| Principal | `#1D4ED8` | Acción primaria, selección, enlaces |
| Principal claro | `#E0E9FF` | Cabeceras operativas y fondos de contexto |
| Barra de navegación | `#0F172A` / `#FFFFFF` | Encabezado de todas las pilas |
| Acento | `#C2410C` | Avisos, foco y datos que requieren atención |
| Fondo | `#EEF2F7` | Pantalla |
| Superficie | `#FFFFFF` | Tarjetas y secciones, con sombra `depth` |
| Texto / secundario | `#0F172A` / `#475569` | Lectura y ayuda |
| Error | `#B42318` | Error confirmado, acompañado de texto |
| Separador | `#E2E8F0` | Borde fino de tarjetas |
| Borde de control | `#64748B` | Identificación de inputs/acciones delineadas |

Estados del trabajo, siempre con texto e icono además del color:

| Estado | Fondo / texto |
| --- | --- |
| Nuevo | `#F1F5F9` / `#334155` |
| En proceso | `#DBEAFE` / `#1E40AF` |
| Detenido | `#FFEDD5` / `#9A3412` |
| Terminado | `#DCFCE7` / `#166534` |
| Entregado | `#CCFBF1` / `#115E59` |
| Cancelado | `#F3F4F6` / `#4B5563` |

Espaciado: 4, 8, 12, 16, 24 y 32. Radio de acción: 12; tarjeta: 16; cabecera: 24. Acción compartida: altura mínima 48. Formularios: máximo 720; espacios de trabajo/listas: máximo 1040; diálogos: máximo 560 y 92% del ancho disponible.

Movimiento: entrada de sección 260 ms con opacidad y 8 px, 40 ms entre filas; pulsación 0.98 durante 120 ms; elevación de tarjeta 2 px durante 180 ms. Ninguna animación retrasa una acción y todo respeta «reducir movimiento».

Texto principal: 16/24; ayuda: 14/20; títulos: 18/24, 22/28 y 26/32. Se conservan fuentes de plataforma y escalado; no se agregan fuentes descargables ni animaciones decorativas. Iconos: MaterialCommunityIcons existente.

En texto consultivo, pedir la variante semántica Paper del tema: `bodyLarge` para lectura principal y `bodySmall` para metadatos o ayuda. `Text` sin variante usa `fonts.default`, que no garantiza la rampa ni el interlineado de cuerpo. No corregir roles distintos cambiando ese valor global, añadiendo tamaños locales o creando otro wrapper de texto por rutina.

## Componentes existentes, no otro kit

- `LoadingIndicator` y `LoadingGlyph` en `ui/LoadingFeedback.tsx`: espera indeterminada compartida. La consulta muestra un nombre visible/accesible; el botón conserva su texto y estado ocupado/bloqueado. El giro decorativo no añade otro objetivo accesible. En un reintento de lectura con error persistente, el botón ocupado es suficiente: no duplicar el indicador encima.
- `ProcessProgress`: barra determinada de altura común, con nombre y porcentaje accesible procedente del proceso real. Nunca simula avance ni declara éxito al llegar a 100%; el propietario del proceso decide cuándo termina.
- `useReducedMotion`: una suscripción compartida a la preferencia del sistema/navegador. Antes de conocerla, si no está disponible o si falla la consulta inicial, el indicador permanece estático. Los cambios se aplican en vivo sin reiniciar procesos, mover foco ni cambiar datos. La alternativa estática mantiene el nombre y la señal de espera. El movimiento se reserva a la espera y a revelar contenido relacionado; no entradas decorativas, navegación animada, retrasos artificiales ni otra librería. La política de movimiento no se deriva de `animation.scale` de Paper: reducir duraciones no detiene necesariamente un bucle.
- `WorkSurface`: agrupa controles de consulta y datos relacionados con borde y color del tema. `WorkFormActions` enmarca acciones al final; dentro de otra sección usa un separador, no otra tarjeta. `Section tone="summary"` distingue datos de referencia (negocio, capacidad, plan) de acciones, sin alterar roles ni foco.
- `WorkMasthead`: cabecera operativa en petróleo claro para situar la pantalla y aumentar la jerarquía del título o entidad. Úsala en puntos de entrada, no en cada tarjeta ni en diálogos.
- `WorkReveal`: aparición de métricas y datos de identidad, o cambio de sección del detalle. Solo opacidad, 150 ms, sin retrasar ni desmontar controles, sin animar filas ni capturas. Usa la misma preferencia de movimiento reducido; en esa ruta el contenido es inmediato.
- `ActionButton`: conserva API de Paper, bloqueo durante carga, estado accesible y objetivo táctil; aplica radio común. `style` y `contentStyle` del consumidor siguen admitidos.
  En web, sincroniza expansión, selección y carga mediante el `touchableRef` público de Paper sobre el objetivo interactivo, no su Surface. Conserva la referencia del consumidor; no reconstruye el botón.
  Durante carga MD3 conserva `disabled` y distingue proceso de indisponibilidad con `primaryContainer`/`onPrimaryContainer` en el tema local del botón; `outlined` usa borde `primary`. No cambia los roles globales de deshabilitado, colores disponibles/inactivos, nombres ni política de movimiento. Respeta overrides del consumidor y conserva sin reinterpretar un tema MD2 explícito.
- `Page`: fondo, ancho y espaciado compartidos; conserva scroll y áreas seguras.
- `SectionHeading`, `FormStep` y `StatusTile`: identidad/acción, pasos de recepción y contadores operativos, sin inventar datos o imponer campos adicionales.
- `DetailWorkspace`: cinco secciones persistentes; oculta las inactivas visualmente y para accesibilidad, pero no desmonta sus propietarios de captura. Cambiar sección no descarta un borrador.
- `MoneyOverview`: reutiliza la consulta existente de pagos y exige identidad, versión y estado actuales. Consulta incompleta/no disponible no se convierte en saldo cero. Garantías reutiliza los conceptos ya consultados y comprueba trabajo/versión; no agrega consultas por tarjeta.
  Su bloque de saldo reserva una base flexible antes de distribuir espacio a Registrado/Pagado; los totales secundarios envuelven debajo cuando no caben. No comprimir el saldo a una columna de caracteres, reducir la tipografía, truncar importes ni cambiar cálculos para resolver el ancho compacto.
- `Dialog` en `ui/AppDialog.tsx`: conserva la API/subcomponentes Paper, unifica ancho/radio y permite envolver acciones. En web entra por un encabezado neutral, contiene Tab/Shift+Tab, respeta cierre permitido con Escape y devuelve foco al disparador. No sustituye el comportamiento nativo de regreso.
- `Section` y `JobCard`: superficie blanca delineada, radio común, sin sombra decorativa.
- `FieldInput` en `ui/forms.tsx`: etiqueta visible/accesible, ayuda o error (no ambos), aviso de error y foco cuando el campo es editable. Presenta el resultado del validador propietario, no valida ni normaliza capturas. Ayuda/error usa bodySmall del tema (14/20), no los 12px internos de HelperText; el feedback no limita el escalado de fuente. La composición nativa con fuentes grandes requiere su propia verificación, no se acredita con una captura web.
- `AccessPage` en `ui/access-presentation.tsx`: contenedor desplazable y adaptación al teclado para formularios de acceso, con cabecera compartida. No gestiona identidad, credenciales, sesiones ni resultados. En web, al entrar o cambiar el título enfoca su encabezado local; Tab continúa al primer campo. Editar un valor o redimensionar no vuelve a ejecutar ese foco ni interrumpe la corrección de errores. El encabezado no agrega una parada al recorrido Tab.
- `FormFields`: columnas con envoltura por ancho disponible, no por nombre de dispositivo; conserva claves de los campos. Ancho estrecho: una columna. Las notas extensas permanecen a ancho completo.
- `RecordRow`: agrupa integrantes, invitaciones y plantillas dentro de una sola superficie, con separadores; evita tarjetas anidadas por registro.
- `RecordAction`: fila pulsable para nombres de servicios, insumos y negocios; identidad y descripción completas, sin límite de líneas, chevron, estado accesible y objetivo mínimo compartido. Conserva callbacks, claves y bloqueos de cada propietario; no consulta ni guarda datos.
- `ChoiceCard`: selección de plan/periodo con texto, icono, borde y estado accesible, no solo color. En web conserva rol botón y anuncia selección con `aria-pressed`; nativo conserva `accessibilityState`. Precios/capacidad proceden del catálogo consultado; seleccionar no activa una contratación.
- `JobStatusBadge`: texto e icono, además de color semántico para los seis estados. No modifica el estado del trabajo.
- `DataState`, notas opcionales y selectores siguen reutilizados. Campos/diálogos conservan reglas y validación propias; extraer patrones solo por repetición real.
- `DataState` se reutiliza para el aviso general de una captura u operación. El consumidor proporciona `error`, sin añadir reintento ni mover consultas o borradores por razones visuales. Los errores de campo permanecen junto al input; el resultado informativo (`notice`) y la recuperación local mantienen sus lugares y acciones propios. La reutilización visual no convierte un fallo en éxito ni en un nuevo envío. La cobertura por pantalla vive en el plan técnico, no en este contrato.
- `ItemInput` admite ayuda opcional y la transmite al `FieldInput` existente: etiqueta breve y contexto/formato visible asociado al campo. El error conserva prioridad sobre la ayuda; consumidores sin ayuda mantienen su presentación. No introducir validadores, anchos fijos o fuentes menores para resolver una etiqueta larga.
- El texto de error de `DataState` usa la variante `bodySmall` del tema (14/20), no el `Text` predeterminado con interlineado dependiente de la plataforma. Conserva rol de alerta, anuncio amable y escalado del sistema; no impone un límite de líneas.
- El mensaje vacío de `DataState` es lectura principal: usa `bodyLarge` (16/24) y conserva el color secundario, centrado y texto íntegro. No hereda `fonts.default`, no limita líneas ni añade acciones; cada consumidor mantiene su criterio de vacío, mensaje y recuperación existentes.

Paper calcula radios distintos por componente: cambiar `roundness` no basta para uniformar botones y tarjetas. Los wrappers aplican el radio de su rol explícitamente.

`Dialog.Content` separa sus bloques mediante `spacing.sm` (8), manteniendo el estilo del consumidor al final para respetar overrides. El cuerpo conserva su scroll y las acciones permanecen fuera, alcanzables sin recortar el contexto. Las advertencias extensas usan una variante semántica del tema; no se reduce texto para evitar scroll.

Los documentos e imágenes exportables conservan su paleta de impresión independiente (`SummaryImage`): no heredan automáticamente la apariencia de pantalla.

## Verificación y continuación

Los anchos de prueba se acreditan con `innerWidth` y las dimensiones DOM del contenido, no con el bitmap o el tamaño solicitado al proveedor. Zoom/DPR pueden cambiar la equivalencia: calibrar y medir antes del recorrido. Restaurar cualquier override temporal al terminar; una capacidad de ancho no acredita por sí sola todas las pantallas ni un dispositivo nativo.

Pruebas de contraste de tokens: texto/acción/ayuda/error y seis estados ≥4.5:1; borde de control sobre blanco ≥3:1. Esto no certifica toda la accesibilidad de la app ni estados deshabilitados. Tests protegen además medidas y conexión de todos los contenedores de navegación.

Evidencia de la base: [resultados](../.atl/theme-a-20261008/RESULTADOS.md). Aplicación a pantallas: [jerarquía operativa](../.atl/design-screens-20261008/RESULTADOS.md) y [formularios/administración](../.atl/design-forms-20261008/RESULTADOS.md). Continúan ajustes finos y accesibilidad completa; seguimiento en [pendientes](pendientes.md).

## Composición operativa

Priorizar identidad y siguiente acción; después estado/fecha/saldo, contenido del trabajo y tareas secundarias. El menú agrupa clientes/catálogos, administración y acceso, manteniendo los permisos existentes. Reportes queda bajo las prioridades de Inicio. Formularios específicos conservan validación, recuperación y confirmaciones: no hay un constructor universal.

Objetivo visual: herramienta de uso diario en celular/tableta/computadora, variación baja (2/10), movimiento mínimo (1/10), densidad moderada (5/10). Es un criterio de composición, no un requisito para agregar animaciones. Primera versión solo clara.

## Formularios progresivos

Mostrar primero lo necesario para la tarea, con etiquetas cortas; el formato o una condición breve se colocan en ayuda. Notas, compra, garantías y plantillas son progresivos. Un error conocido abre su apartado opcional y este permanece abierto mientras se corrige: no enlazar la expansión únicamente a la presencia del error.

`field-feedback.ts` relaciona errores conocidos UI/API con mensajes de sus contratos existentes. Cada consumidor limita la relación a campos que realmente muestra; identidad, almacenamiento, respuesta incierta o un campo ausente mantienen el aviso general. No duplicar ese aviso con un error de campo ni desbloquear una intención incierta por razones visuales.

Ocultar presupuestos después de inicializarlos conserva su propietario de captura y lo retira de la accesibilidad. Antes de la primera apertura no se monta ni consulta ese apartado. Esto protege notas/selección local durante la sesión; no promete nueva persistencia entre sesiones.

`ActionButton` puede encogerse dentro de su contenedor y las filas envuelven acciones. Paper mantiene el texto del botón en una línea: se acortan etiquetas contextuales sin perder la identidad en el nombre accesible; esto **no acredita todos los textos largos ni el escalado extremo**. Mantener esos casos en la revisión pendiente, no desactivar el escalado.

Los nombres de registros son contenido, no etiquetas de acción de una línea: usar `RecordAction` en selección/edición, no incrustar el nombre dentro de un botón. Encabezados ampliables largos y descripciones de giro/zona admiten varias líneas. Mostrar/ocultar contraseña conserva su icono y foco, con área de 48 × 48. [Revisión acotada de textos, tamaños y teclado](../.atl/design-final-20261008/RESULTADOS.md); no certifica todas las pantallas ni escalado nativo.

## Comunicación, archivos y garantías

`InfoHint` presenta una ayuda breve con icono y texto; `StateLabel` indica un estado de consulta con texto envolvente. Ninguno es pulsable ni comunica éxito por el color. Reutilizan tokens/Paper; no sustituyen los estados del dominio ni los avisos de fallo.

Los estados de trabajo, saldo, presupuesto e integrantes/invitaciones reutilizan `StateLabel`, no un `Chip` anunciado como botón deshabilitado. Los estados del trabajo conservan sus colores/iconos semánticos; el icono decorativo queda fuera del anuncio accesible. Las acciones y filtros sí mantienen semántica pulsable. El acceso al presupuesto ofrece consulta al trabajador o cuando el trabajo está cerrado, sin insinuar una creación disponible.

En acceso, agrupar cuenta/código/contraseña y colocar el siguiente paso junto al resultado. Distinguir solicitud recibida, correo pendiente de confirmar y confirmación comprobada; una etiqueta o icono no autoriza el acceso. Acciones breves conservan nombres accesibles completos. Login también usa `FieldInput`, conservando handles de foco para avanzar de correo a contraseña. Prioriza el primer dato faltante y retira el error de ese intento al editar: dos campos no deben competir por autofocus ni interrumpir la corrección. Registro y recuperación retiran solo el error del campo al editarlo; la discrepancia entre contraseñas depende de ambos campos. Se vuelve a validar al continuar: retirar feedback obsoleto no declara válido el valor ni borra un fallo general de conexión/proveedor.

La edición de ajustes distingue borrador recuperado de captura nueva. Volver conserva el borrador; descartar requiere una decisión con «Conservar edición» y «Descartar edición». Solo limpia captura local sin intención pendiente; contacto, firma y plantillas guardados no cambian.

Mensajes separa destinatario/contenido, vista previa y preparación explícita. Plantillas y adjuntos son progresivos; el historial usa registros agrupados con metadata completa y acción para consultar el snapshot. Preparación no equivale a envío. PDFs y medios también usan `RecordRow`; no anidar una tarjeta por archivo.

Garantías separa plazo calculado, condiciones ampliables y reclamación con evaluación. Duración desconocida se muestra «Sin especificar», nunca cero. Reclamaciones, intervenciones y reemplazos se montan en la primera consulta y permanecen montados al ocultarlos, fuera del recorrido accesible; esto conserva la captura de la sesión, no agrega persistencia entre sesiones. Formularios de falla/resolución usan `FieldInput` y mantienen las confirmaciones/permisos existentes.

## Búsqueda y acciones por rol

`SearchInput` envuelve Searchbar de Paper y normaliza el rol web a `searchbox`: referencias, props y rol explícito del consumidor se conservan; nativo mantiene su valor predeterminado. Sin callback explícito, la lupa enfoca el campo y lo indica en español. La barra MD3 vacía oculta su acción de limpiar mediante la API de Paper; al limpiar en web se devuelve foco al campo. Paper conserva la limpieza y el consumidor su callback, sin duplicar cambios de texto. No introduce estado, consultas ni validación. Se reutiliza en trabajos, clientes, catálogos, giro y zona horaria.

La búsqueda de trabajos reúne entrada y envío explícito en una fila adaptable; icono, Enter y limpieza mantienen sus callbacks. Estado y entrega reúne avance principal y fecha manual antes de transiciones secundarias, sin eliminar confirmaciones ni guardas. El trabajador consulta «Datos del negocio»; «Administración» corresponde al propietario. No agregar animaciones para este acomodo. [Evidencia y límites](../.atl/design-flow-20261008/RESULTADOS.md).

## Recepción y edición ágil

En edición de servicio web, entrar en un concepto editable enfoca su nombre mediante el handle mínimo del campo compartido. Editar otros valores no vuelve a ejecutar ese foco; captura con intención pendiente o trabajo cerrado no recibe enfoque de edición automático. Se conserva el comportamiento de teclado nativo.

La recepción permite avanzar con Enter entre cliente nuevo, descripción de lo recibido y motivo, sin guardar automáticamente; el motivo conserva varias líneas. Los modos anuncian cliente/equipo y elección actual en su nombre accesible. Paper Button no transfiere el estado de selección del contenedor a su TouchableRipple interno; no dar por acreditada la selección solo por una prop estructural.

Ayuda de precio junto al campo opcional, no como instrucción extensa al final. Conservar captura y descartar se agrupan como alternativas secundarias a Guardar trabajo. En edición de servicio, recuperación/descarte quedan en Otras opciones de edición, manteniendo confirmaciones; un descarte local confirmado reemplaza el aviso anterior de borrador guardado. No cambia catálogo, snapshot, estado de realización ni intención pendiente. [Pruebas y límites](../.atl/design-reception-20261008/RESULTADOS.md).

## Insumos, presupuesto y pagos

Recuperar/deshacer la edición de insumos utiliza Otras opciones de edición, igual que servicios, sin quitar confirmaciones. Opciones de origen/estado de insumo y método de pago anuncian la selección en su nombre accesible, conservando acciones y bloqueos.

Historial de pagos reutiliza RecordRow; conservar fecha, autor, motivo y relación de anulación, sin confundirla con devolución. Captura de pago aclara que registra dinero ya recibido y no procesa tarjeta/transferencia.

Preparación de presupuesto inicializa selección una sola vez durante la sesión del editor; ocultar/reabrir no selecciona conceptos otra vez, incluso si todos fueron desmarcados. Guardado confirmado finaliza esa preparación. No promete persistencia nueva entre sesiones, ni evita revalidación de precios/versiones al guardar. Descarte de concepto reemplaza aviso anterior únicamente tras limpieza local confirmada. [Evidencia](../.atl/design-financial-20261008/RESULTADOS.md).

## Fichas y catálogos

Clientes, servicios, tiendas y refacciones reutilizan SearchInput, con limpieza nombrada en español. Clientes mantiene búsqueda remota con debounce y carga explícita mientras reemplaza resultados; catálogos filtran localmente. Distinguir sin registros de sin coincidencias y ofrecer limpiar búsqueda, no sugerir crear registros para resolver un filtro.

La fila de cliente usa RecordAction con nombre completo y contacto. Fichas agrupan Ver trabajos/Editar con identidad en el nombre accesible; los equipos asociados permanecen visibles sin buscador. Notas internas se consultan explícitamente.

Catálogos mantienen nombre, precio/estado y duración de garantía a la vista. Descripciones y condiciones completas se abren en su propia sección; no truncar datos ni ocultar acciones de administración al propietario. Trabajador solo consulta. Recarga/descarte del editor son secundarios y conservan guardas y confirmación. [Evidencia acotada](../.atl/design-records-20261008/RESULTADOS.md).

## Administración progresiva

Equipo prioriza capacidad e integrantes antes de la invitación. Cada acción de acceso identifica a la persona en su nombre accesible y la confirmación muestra el destinatario del cambio, sin sustituir permisos ni versiones.

Locales conserva capacidad y registros incluidos visibles; vinculación y cierre/reapertura se consultan explícitamente. Los errores/carga de la consulta de ciclo de vida permanecen fuera del apartado colapsable: simplificar el acomodo no debe esconder un fallo. Ajustes agrupa descarte entre opciones secundarias y mantiene guardas de intención pendiente. Suscripción usa estado de consulta y ayuda de pago simulado cerca del total, no un resultado de cobro real. [Evidencia](../.atl/design-admin-20261008/RESULTADOS.md).

## Casillas compartidas

CheckItem se adopta en presupuesto, alta de servicio, resumen de mensajes y ajustes. Conserva estado/callback del consumidor, etiquetas envolventes y área mínima del tema. En web comunica checked/unchecked/mixed explícitamente; el icono no aporta una segunda parada de foco. Espacio activa una vez por pulsación, Enter sigue el controlador instalado. En nativo delega a Checkbox.Item de Paper. No añade persistencia ni cambia valores predeterminados. [Verificación web y límites](../.atl/design-accessibility-20261008/RESULTADOS.md).

## Confirmaciones y regreso

Las acciones finales nombran su efecto (Retirar acceso, Registrar pago, Descartar edición), no solo Confirmar. La alternativa indica qué se conserva. AppDialog mantiene Paper y sus guardas, pero no renderiza un diálogo cerrado: al reiniciar la decisión no queda texto residual durante una salida animada. El foco web vuelve al disparador conectado; retirar un diálogo subyacente no roba el foco de la decisión superior. El cierre del fondo se anuncia en español en web. Mantener las reglas y versiones en el consumidor. [Verificación y límites](../.atl/design-confirmations-20261008/RESULTADOS.md).

Después de descartar una captura de estado/fecha, sustituir el aviso de guardado por el resultado del descarte únicamente al confirmar la limpieza local. Cancelar la confirmación conserva los valores; descartar no modifica los datos registrados.

## Recuperación de campos y notas

FieldInput asocia la ayuda o error visible mediante identificador estable y aria-describedby en web, sin reemplazar referencias aportadas por el consumidor. Los errores comunican aria-invalid; al corregirlos se retira la referencia al mensaje que ya no existe. En nativo conserva el hint y el anuncio existentes. No modifica límites ni validadores del dominio. Al enfocar un error editable en web, revelar el contenedor completo (etiqueta, campo y feedback) con desplazamiento nearest, sin animación ni scroll global forzado. No repetir el desplazamiento en cada pulsación ni modificar el comportamiento nativo.

OptionalNote conserva su valor en el propietario de la captura. Un error que abre la nota también retiene esa apertura: borrar el error al empezar a corregir no debe cerrar el editor ni interrumpir la escritura. Ocultar y volver a abrir no descarta el texto. [Verificación y límites](../.atl/design-form-recovery-20261008/RESULTADOS.md).

## Recepción y edición de fichas

Recepción reutiliza FieldInput también para los tres datos principales y mantiene el avance Nombre → identificación → motivo mediante el handle de foco compartido. Autofill de nombre/contacto no cambia validadores ni relaciones; no añadir búsqueda de equipos del cliente.

La edición de cliente/equipo muestra identidad actual y campo principal antes de datos opcionales. Contacto o marca/modelo/identificadores se abren explícitamente; un error en esa sección la abre y la mantiene disponible al corregir. Domicilio ocupa ancho completo y cuatro líneas iniciales, sin recortar texto ni cambiar el límite de 500 caracteres. Los límites se consultan desde el mismo dominio que valida la ficha; no fijar otra matriz de negocio en UI.

Volver conserva la captura; reabrir distingue captura recuperada de datos registrados. Descartar aparece en opciones secundarias y requiere confirmar que solo se retira la edición local. Una intención pendiente no permite descartarse; errores de limpieza permanecen visibles. [Verificación y límites](../.atl/design-customer-equipment-20261008/RESULTADOS.md).

## Archivos y consulta de garantías

Los videos web se validan como originales: la resolución elegida es un límite, no una promesa de reducción. La compresión y la etiqueta Ahorrar datos pertenecen al runtime nativo. La acción de descarte de captura queda entre opciones secundarias, con alternativas explícitas y sin desbloquear intenciones pendientes.

Garantías distingue ausencia total de conceptos y grupo filtrado vacío. El segundo permite volver a todas las garantías; no cambia fechas ni resuelve cobertura. El vacío total no propone editar un trabajo cerrado. [Cobertura y límites](../.atl/design-files-warranty-20261008/RESULTADOS.md).

## Reclamaciones y selección de opciones

Filtros y secciones operativas usan SelectionButton: un objetivo Paper TouchableRipple con selección controlada, aria-pressed web y accessibilityState nativo. Paper Button instalado no reenvía ese estado al nodo interactivo; no añadirlo a su superficie externa como sustituto. Mantener ActionButton para acciones ordinarias. Inicio distribuye cuatro estados en pares en ventana compacta y una fila al expandir; texto sin altura fija. [Evidencia y límites](../.atl/design-professional-goal-20261008/RESULTADOS.md).

SelectionButton también controla plantillas, categoría/calidad de archivo y grupos de garantías. Los bloqueos siguen en el consumidor y se reflejan en el objetivo interactivo. El handle de foco permite volver al filtro Todas después de retirar la acción del vacío. No aplicar plantillas sin la confirmación existente ni cambiar una intención de archivo pendiente.

Diagnóstico comparte asociación de ayuda/error y foco de FieldInput; conserva los límites y reglas de corrección del dominio. Descartar requiere una decisión, limpia únicamente captura local y bloquea acciones durante esa limpieza; cancelar conserva el texto. El diagnóstico registrado no cambia por descartar.

Los diálogos limitan su superficie a la altura de ventana disponible y sus insets. El cuerpo conserva el texto completo en un ScrollView; las acciones quedan fuera de él y pueden envolver. En web, el cuerpo tiene una parada de foco para lectura/desplazamiento por teclado; después siguen los campos y decisiones. No recortar una falla o identidad para hacer caber la confirmación. Mantener las guardas de cierre y teclado nativo de Paper; no inferir prueba de teclado nativo a partir del navegador.

ActionButton usa el texto simple como nombre accesible y Accordion su título simple; los iconos no forman parte del nombre de la acción. La etiqueta explícita del consumidor tiene prioridad para conservar identidad/contexto. Contenido React compuesto sin etiqueta continúa con Paper; no convertir JSX arbitrario a texto ni deducir nombres de iconos.

Cuando la acción externa Limpiar búsqueda desaparece al recuperar un listado, el consumidor devuelve foco web al SearchInput mediante su referencia pública. Limpiar la consulta no debe dejar el teclado en el documento. Mantener debounce, filtros y callbacks existentes; no forzar foco nativo ni sustituir la limpieza interna del buscador.

Un listado filtrado vacío describe el criterio vigente, no afirma ausencia total de registros. Ofrece recuperar desde ese vacío sin obligar a volver arriba: quitar búsqueda conserva estado; quitar estado conserva búsqueda. Si la acción desaparece, el foco web vuelve al buscador o al filtro global persistente. No convertir esta presentación en otra consulta o regla de negocio.

Las decisiones de seguimiento muestran equipo y cliente completos del detalle actual antes de describir el efecto. La identidad del fondo puede quedar fuera de vista en compacto o al desplazar; no depender de ella para confirmar cambio, reemplazar borrador o descartar. El contexto es presentación, no autoridad para elegir el registro ni construir la transacción.

Los filtros embebidos de tienda/refacción usan SearchInput compartido con su límite vigente200 y filtrado local. Separan ausencia de opciones de búsqueda sin coincidencias; limpiar devuelve foco al campo mediante el comportamiento del wrapper. Los reintentos de acceso usan ActionButton, no otra identidad visual. TextInput.Icon de contraseña permanece como icono Paper dentro del FieldInput, no como campo alternativo.

Un selector obligatorio desplegable mantiene sus opciones y error visibles hasta corregir la selección. La validación enfoca su encabezado local solo web; no el primer control de la página. Al elegir retira el mensaje, sin cambiar validadores ni guardado. RepairSectorPicker recibe mensaje opcional; consumidores sin error conservan expansión manual. El alta de negocio enfoca su SectionHeading al entrar al formulario fuera del navegador.

El descarte de un archivo local identifica tipo y categoría vigentes (Foto o Video y su clasificación) desde el borrador antes de explicar qué se quita. No afirma eliminar el original, una carga remota ni la preparación de otra persona. Mantener reservas pendientes protegidas y limpieza existente.

La decisión de aplicar una plantilla identifica el trabajo (equipo y cliente actuales) y la plantilla seleccionada dentro del diálogo. La cabecera conserva esa identidad cuando los datos están disponibles; la ayuda inicial permanece como fallback. Este contexto no cambia qué borrador se modifica ni autoriza compartir.

Las decisiones de edición identifican el concepto registrado; si ya no está disponible, usan el nombre de la captura. Nombran el efecto (Usar datos actuales o Descartar edición), no Confirmar genérico. Los opcionales con campos consecutivos agrupan su contenido con styles.gap del sistema, sin añadir espaciado global a Accordion. En presupuesto, selección vacía explica junto al guardado que hace falta elegir al menos un concepto; no sustituye validación ni autorización.

Cuando desaparece o se oculta el disparador, el diálogo web vuelve al encabezado de su Section persistente; una decisión padre activa tiene prioridad sobre el fondo. El encabezado admite foco programático sin otra parada de Tab. Mantener la decisión abierta durante limpieza local para no restaurar un disparador que se retirará después.

Si también se retira la sección de captura, el consumidor puede enlazar `Dialog.focusReturnId` con `Section.headingId` persistente, generado por useId; no buscar el primer encabezado de toda la página. Servicios solicitados y conceptos registrados usan RecordRow para separar identidades completas sin anidar tarjetas. Al quitar un servicio solicitado, devolver foco a Agregar servicio nuevo después de actualizar la lista.

Cuando editor y listado reemplazan también el DOM del encabezado, comparten un identificador local y el diálogo resuelve su destino al cerrar, no solo al abrir. `SectionHeading.headingId` permite ese retorno programático sin otra parada de Tab. Catálogos conservan la decisión abierta hasta terminar la limpieza local; sus filtros Activos/Archivados usan SelectionButton. Domicilio de tienda admite varias líneas con el límite vigente500, sin truncar el dato.

Cuando una ficha alterna consulta y edición dentro de la misma ruta, SectionHeading y Section del editor comparten su identificador local. Al cambiar modo, el consumidor enfoca el encabezado recién montado solo en web; no pierde el teclado en el documento ni enfoca el primer título global. El descarte usa ese destino dinámico y el nombre registrado, conservando las guardas de captura pendiente.

Si la cabecera de consulta permanece mientras aparece el editor, usar identificadores distintos: entrar enfoca el editor y salir vuelve a la cabecera persistente. El diálogo conserva prioridad del disparador al cancelar y usa la cabecera al retirar la captura. La acción de volver nombra la conservación del borrador cuando ese es su efecto; no implica descartar ni guardar remotamente.

`Accordion` conserva List.Accordion de Paper y títulos completos. En web comunica expansión sobre el encabezado pulsable de su propio ámbito, sin consultar otros controles de la página. Conserva estado/callback de consumidores controlados; solo mantiene visibilidad local cuando no recibe expanded. En nativo delega a Paper sin sustituir teclado ni estado. No utilizar este puente dentro de AccordionGroup; los consumidores actuales no usan grupos.

La resolución muestra concepto y falla reportada antes de la evaluación. La confirmación identifica el concepto y nombra el cierre elegido; cancelar permite seguir evaluando. Intervención identifica concepto/falla y reemplazo distingue pieza original y nueva. No alteran permisos, estados, payloads ni cobertura.

El formulario de nueva reclamación conserva captura al ocultar y abre su sección ante errores de concepto/falla. Los errores mantienen el campo compartido y su foco. RadioItem conserva Paper nativo; en web aporta estado checked explícito, un solo objetivo de foco por opción, etiqueta completa y Espacio/flechas dentro de grupo sin activación repetida. Selección y callbacks siguen en el consumidor. No usar un icono como otra opción pulsable. Adoptado también en recepción, catálogo de servicio/refacciones, canal de respuesta, archivo del mensaje, giro y zona. Cada conjunto exclusivo tiene un grupo con nombre; las categorías de giros comparten el mismo grupo. Al seleccionar una zona y cerrar sus opciones, el foco web vuelve al encabezado del selector, no al documento. [Goal y evidencia](../.atl/design-professional-goal-20261008/CORTE.md).

### Estados financieros indeterminados

Mostrar el estado una vez y una causa concreta como apoyo (ausencia de conceptos o conceptos sin precio), no repetir el mismo texto como estado y valor. Sin consulta resuelta no se inventa un saldo. Mantener los importes registrados/pagados separados del saldo calculable y conservar el calculador del dominio.


`FieldFeedback` comparte HelperText de Paper para ayudas/errores de selectores y otros grupos: bodySmall del tema y sin cap heredado de escalado, conservando padding, visibilidad, color, identificadores y semántica aportados por el consumidor. FieldInput lo reutiliza con su espaciado compacto. El wrapper no valida, abre opciones ni mueve foco: esas decisiones siguen en el propietario. No sustituye un aviso general por un error de campo.


La entrada web a Avisos enfoca su SectionHeading neutral mediante el hook compartido de entrada de rutas. La corrección de un campo, la actualización de la consulta o el cambio de ancho no vuelven a enfocar la cabecera; los errores siguen el FieldInput propietario. Esto no altera navegación, creación de recordatorios ni recuperación de intenciones.

En pantallas retenidas por el navegador de rutas, la entrada y el regreso web usan un encabezado estable con `useFocusEffect` y callback memoizado por su identificador, no por datos consultados, filtros o ancho. Inicio, Trabajos, Mi suscripción, Mis locales, Clientes y equipos, Ficha del cliente, Historial y Avisos reutilizan `useRouteHeading`; el componente SectionHeading aporta el objetivo semántico y el wrapper Page no enfoca indiscriminadamente todas las superficies. Tab continúa desde el encabezado sin iniciar una operación. El foco nativo conserva su comportamiento original. La selección local de un plan o periodo no vuelve a enfocar el encabezado ni confirma una contratación. El historial nombra su alcance (cliente o equipo) en el encabezado y deja la página como apoyo, conservando los filtros de lectura. La ficha mantiene por separado su transición de foco al abrir/cerrar edición.

Actualizar Inicio/Trabajos conserva el bloqueo durante la consulta. Si deshabilitar el botón pierde su foco web, la acción manual captura esa intención y lo recupera al terminar únicamente cuando el foco sigue en el documento, el disparador está montado, visible y habilitado. Cambiar a otro control o salir de la ruta impide ese retorno. La actualización automática y el gesto de refresco no capturan intención de foco; no aplicar autofocus global a todos los botones ocupados. ActionButton acepta refs públicas inicialmente nulas sin cambiar la protección de carga de Paper.

Una restricción de capacidad se explica dentro del grupo que contiene la acción afectada, no en un párrafo alejado del botón. Mis locales reutiliza InfoHint junto a Crear local y, si hay candidatos, una vez antes del grupo de vinculación. Conservar las causas y guardas del dominio: acercar la ayuda no habilita la operación ni sustituye un error general por un aviso repetido.


Los campos de RecordEditor usan los mismos límites de recordFieldLimits para maxLength y mensajes, sin otro mapa de valores UI. Domicilio conserva varias líneas y nota su revelador opcional. La restricción de entrada no sustituye la validación propietaria al guardar ni sanea por su cuenta una captura recuperada.


El catálogo de servicios enfoca su encabezado local al pasar entre listado/editor o cambiar concepto en web; las modificaciones de fields no vuelven a ejecutar ese efecto. El diálogo de descarte conserva el nombre completo de la captura y mantiene las decisiones separadas de guardar/archivar/reactivar.


En web, FieldInput multilínea con etiqueta de texto muestra esa etiqueta encima del área desplazable, no flotando sobre el textarea: el scroll no tapa su nombre. Conserva accessibilityLabel del consumidor, mensajes/asociaciones/foco y límites. Campos de una línea, etiquetas no textuales y nativo conservan la composición Paper original. No ocultar contenido ni aumentar padding para simular un encabezado fijo.


ActionButton solo deriva el nombre accesible cuando children es texto simple. Un botón con fragmentos JSX, icono y destino dinámico necesita accessibilityLabel explícita que identifique acción y destino; conservar callbacks/icono visible, sin recorrer JSX arbitrario para adivinar texto. Los enlaces de garantía original/intervención aplican este contrato.


En Archivos, documentos disponibles preceden a la consulta variable de adjuntos: su expansión no desplaza las acciones PDF posteriores al foco. No forzar scroll ni reenfocar al completar una consulta. Mantener el orden lógico de lectura/Tab y la identidad de los componentes y sus capturas.


Reportes por periodo reutilizan RecordRow para separar contexto, métricas y servicios. Los importes usan la tipografía monetaria del tema; la interpretación usa InfoHint, no otra tarjeta de estado. Cada servicio conserva nombre completo y cantidad/unidad del contrato. Agrupar presentación no modifica cálculos, permisos ni alcance temporal.


El resumen ampliado comparte jerarquía RecordRow/InfoHint del reporte por periodo. Copia privada usa etiqueta compacta visible y nombre accesible que conserva contexto; la confirmación sigue antes de exportar. La falta de acción en el operador es presentación de sus permisos, no prueba suficiente de seguridad remota.


Contexto variable (fecha, identidad extensa) se muestra como contenido que puede envolver, no dentro de etiquetas de acción de una línea. Para opciones de foto, RecordRow muestra fecha completa y Elegir foto conserva acción+fecha en accessibilityLabel. No introducir overrides globales de Button ni truncar el contexto para hacerlo caber.


En conceptos del trabajo, RecordRow conserva la identidad; cantidad, unidad, origen y estado son contexto secundario. El importe tiene etiqueta breve y valor titleMedium; el total registrado usa titleLarge. Información de compra, costo interno y garantía permanece bajo Accordion. No sustituir precios pendientes por cero ni modificar cálculos para presentar una cifra.


En Cobros, saldo conocido reutiliza RecordRow y valor titleLarge; total registrado y pagado neto quedan como contexto. Interpretación secundaria usa InfoHint. No presentar cero como saldo cuando falta el total ni ocultar anulaciones porque el neto sea cero. La jerarquía visual conserva signo de crédito, incompletitud y separación entre presupuesto, dinero recibido y estado del trabajo.


Al retirar un disparador para abrir una captura, el foco web pasa al campo esencial mediante ref pública de FieldInput. El efecto depende de la identidad o modo de la captura, no de cada edición, error o resize; no reenfocar intenciones bloqueadas. Pagos aplica este patrón al importe/motivo; nuevas capturas de conceptos, al nombre y por transición de tipo. No forzar foco en trabajos cerrados. Se mantiene la recuperación y el guardado propietarios.

Al cancelar una selección local cuyo botón desaparece, devolver foco web a su acción estable mediante ref pública y efecto de transición. Marcar el retorno únicamente en la cancelación: no reenfocar por carga, guardado o resize. En fotos, Conservar foto actual elimina solo la selección local y vuelve al selector, sin cerrar opciones ni invocar persistencia.

Las rutas públicas que se conservan en el stack restauran foco web al encabezado por foco de navegación, no solo por montaje ni resize. Bienvenida usa headingId estable en SectionHeading y useFocusEffect; los formularios mantienen su propio foco/validación. No alterar destinos de cancelación para resolver el foco. Acciones breves conservan nombres accesibles completos y contexto visible cercano.

Los envíos por teclado reutilizan la operación guardada del formulario. El error repetido puede requerir reenfocar mediante ref pública: una cadena de error idéntica no vuelve a disparar el efecto de FieldInput. RN Web0.21.2 instalado todavía programa blurOnSubmit después del handler e ignora submitBehavior; en campos que deben conservar foco se usa blurOnSubmit=false solo web junto con submitBehavior=submit nativo. No extender la compatibilidad a todos los inputs sin comprobar su contrato ni inferir prueba nativa por el resultado web.
