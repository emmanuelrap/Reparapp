# Acceso, cuentas y trabajadores

**Documento:** especificación de acceso y administración de cuentas.  
**Acceso inicial:** correo y contraseña con Supabase Auth; perfil personal y rol por taller.  
**Extensión comercial:** suscripción mensual, sin condicionar el acceso inicial a planes o licencias. **Implementación y evidencia:** [plan técnico](implementation-plan.md).

## 1. Identidad y pertenencia

La oferta y los cupos comerciales están en [Planes y suscripciones](subscriptions-contract.md). Una suscripción no sustituye identidad, rol o membresía. Los cupos de activación se comprueban en locales vinculados; los accesos existentes no se retiran automáticamente.

- Cada persona utiliza una cuenta propia y credenciales personales.
- El propietario administra el negocio y también puede operar.
- Propietarios y operadores tienen cuentas personales. El propietario registra su cuenta y configura su negocio según la sección 3; los trabajadores utilizan invitación según la sección 4.
- La identidad puede tener accesos a distintos talleres. Elegir taller no cambia la persona autenticada.
- Una misma cuenta puede ser propietaria en un negocio y trabajadora en otro por invitación. El selector muestra el rol de cada membresía; no permite elegir un rol arbitrario.
- Una persona que solo es trabajadora puede usar **Configurar mi negocio** para crear su primer negocio propio. Los locales adicionales se administran desde **Mis locales**, según el contrato de suscripción, no repitiendo el alta inicial.
- El cliente del taller es un registro de negocio, no una cuenta de acceso a la app.

## 2. Inicio y cierre de sesión

1. Acceder al formulario de inicio de sesión desde bienvenida.
2. Introducir correo y contraseña. El nombre de usuario del perfil no se utiliza para iniciar sesión en el acceso inicial.
3. Validar identidad mediante Supabase Auth, cargar el perfil propio y consultar membresías activas.
4. Si tiene un taller, entrar directamente a Trabajos; si tiene varios, seleccionar uno autorizado.
5. Si no existe acceso activo, mostrar un error sin revelar registros de otros talleres.
6. Cerrar sesión retira el acceso a la navegación privada sin borrar trabajos o capturas.

El correo se normaliza sin espacios exteriores y sin distinguir mayúsculas. La contraseña se trata exactamente como fue introducida, sin recortarla. El formulario valida campos, permite mostrar/ocultar contraseña y bloquea doble envío.

### Regreso del correo de confirmación

En navegador, el enlace de registro vuelve a una pantalla de resultado. La app elimina de la URL los parámetros de sesión y errores antes de consultar Auth. Muestra **Correo confirmado** solamente si `getUser(access_token)` devuelve una identidad con correo confirmado; no confía en el texto del enlace ni decodifica JWT para aprobar el acceso. No importa esa sesión ni cambia una sesión existente: la persona continúa al acceso o vuelve a la app, según su estado.

Enlace vencido/inválido permite solicitar otro correo sin crear otra cuenta ni reenviar contraseña. Un fallo de conexión ofrece comprobar otra vez, con espera máxima de 15 segundos por intento, sin éxito supuesto. El enlace de recuperación se distingue del de registro y orienta al recorrido de código. Confirmar correo no crea un negocio, acepta invitaciones ni concede roles. El reenvío y la recuperación recuerdan revisar **Spam o Correo no deseado**; una solicitud recibida no prueba entrega. Este manejo corresponde al retorno web de Supabase; no supone un callback móvil implementado.

La restauración de una sesión exige validación de vigencia y permisos. Si falta el perfil, no hay membresía activa o no puede validarse la sesión, no se abre el taller; nunca se concede una identidad alternativa silenciosamente. No se evalúan suscripciones, vencimientos de licencia o cupos en este acceso inicial.

La consulta de sesión, validación de identidad y cierre local tienen una espera máxima de 30 segundos por llamada. Si una sesión inválida no puede limpiarse o el cierre no responde, se informa el fallo y se permite reintentar; no se declara éxito ni se adopta la identidad almacenada. El límite de espera no garantiza cancelar un efecto tardío del proveedor.

**Cambiar negocio o local** descarta la selección y vuelve a consultar los accesos. Durante esa consulta no se muestra el contenido privado anterior; al elegir otro negocio se reinicia su navegación. Se conserva el rol consultado de cada membresía y los borradores permanecen separados por identidad y negocio. No se crean ni modifican membresías al cambiar de local.

## 2.1. Recuperar contraseña

En el acceso, **Olvidé mi contraseña** solicita un código por correo. La respuesta no revela si existe la cuenta. Introducir el código, validarlo y escribir dos veces una contraseña nueva de 8 a 128 caracteres; no se recortan espacios de la contraseña. El requisito se muestra junto al campo antes de enviar y el rechazo de longitud se asocia a ese campo. Volver a iniciar sesión después del cambio. El mismo recorrido está disponible durante una invitación y conserva ese enlace.

Registro de propietario, registro desde invitación y recuperación comparten la misma regla local de 8 a 128 caracteres. No se añaden exigencias locales de mayúsculas, números o símbolos. Auth sigue siendo autoridad para aceptar la contraseña y sus políticas adicionales; este ajuste no modifica la configuración del proveedor ni contraseñas existentes.

Supabase verifica el código con `type=recovery`; la app vuelve a validar identidad antes de cambiar credenciales. Código y contraseñas no se guardan en borradores ni registros. Cancelar cierra la sesión local de recuperación, sin eliminar datos. Cambiar de cuenta invalida la autorización local para actualizar otra identidad.

Al cancelar, la autorización local para actualizar la contraseña se retira antes de intentar cerrar la sesión. Si ese cierre falla, se muestra el fallo y se permite reintentar; no se da por cerrada la sesión ni se conserva la autorización de recuperación anterior.

Si el proveedor confirma el cambio de contraseña pero falla el cierre posterior, se informa que la contraseña **ya se actualizó**. La pantalla retira código y contraseñas de la captura y ofrece **Finalizar recuperación**, que reintenta únicamente el cierre, sin volver a cambiar credenciales ni pedir otro código. Antes de cerrar se comprueba que siga siendo la misma identidad; una sesión distinta no se cierra con ese intento. Este estado es local y no se guarda en un borrador. Una respuesta incierta del cambio de contraseña no se presenta como confirmación.

**Configuración técnica:** utilizar la [guía de correos Auth](auth-email-setup.md) para SMTP, plantillas y URL de regreso. La recuperación utiliza `{{ .Token }}` como código numérico completo de 6 a 10 dígitos según la configuración de Auth; no un enlace de cambio de contraseña. El cliente no recorta el código a seis dígitos ni lo convierte a número: conserva ceros iniciales. Auth valida el valor, vigencia y uso. La confirmación de registro utiliza el enlace de Supabase. La configuración no se aplica mediante SQL ni modifica automáticamente Auth.

Referencias oficiales: [solicitud](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [verificación OTP](https://supabase.com/docs/reference/javascript/auth-verifyotp) y [actualización](https://supabase.com/docs/reference/javascript/auth-updateuser). Implementación/evidencia y configuración pendiente viven en el [plan](implementation-plan.md).

## 3. Registro del propietario y configuración inicial

1. En Bienvenida, elegir **Crear cuenta de propietario** e introducir correo y contraseña personales.
2. Confirmar el correo e iniciar sesión.
3. Completar nombre, usuario opcional, nombre del negocio, giro de reparación/mantenimiento y zona horaria.
4. Guardar: el servidor crea perfil si falta, negocio y membresía de propietario en una sola operación; conserva un perfil existente.
5. Entrar al negocio e invitar trabajadores desde Equipo. Giro se puede cambiar después en Ajustes del negocio, solo por su propietario activo.

El recorrido crea un negocio inicial por persona; no contrata planes, cobra, crea sucursales ni impone cupos. Si una sesión todavía no tiene perfil/acceso, **Configurar mi negocio** permite continuar. La invitación pendiente tiene su propio recorrido y no se convierte en alta de propietario.

Campos, 27 giros, permisos y recuperación: [contrato de reparación](repair-business-contract.md). La [alta administrativa](../sql/README.md#alta-administrativa-inicial) permanece como herramienta de preparación, no como paso necesario para cada nuevo propietario. Supabase Auth conserva las credenciales; dar de alta un perfil por sí solo no concede acceso.

## 4. Invitación de trabajadores

La invitación sustituye la provisión administrativa para trabajadores; el propietario tiene el registro autónomo descrito en la sección 3. No utiliza una contraseña compartida ni crea otro taller.

1. El propietario elige el acceso y rol que asignará.
2. El servidor comprueba que el propietario siga activo. Los cupos de planes son una extensión comercial; no condicionan este recorrido inicial.
3. El propietario comparte manualmente una URL con token limitado a ese correo, de un uso y con expiración de siete días. Crear la invitación no envía mensajes.
4. Crea su cuenta o inicia sesión con una existente.
5. La aceptación verifica el correo confirmado actual de la cuenta, el token, el propietario emisor activo y el taller; asigna únicamente rol operador. Si falta el perfil, registra nombre y usuario propio; un perfil existente no se sobrescribe.
6. Repetir la aceptación no duplica la cuenta o el acceso.

La invitación no crea otro negocio para el trabajador ni expone credenciales. La expiración o revocación impide utilizar un enlace que dejó de estar autorizado.

Retirar acceso desactiva la membresía del operador y revoca sus invitaciones aceptadas. No elimina su cuenta, perfil, trabajos, pagos ni antecedentes. Un enlace antiguo no puede reactivarlo; el propietario necesita una nueva invitación. No se permite retirar propietarios ni promover operadores desde este recorrido.

## 5. Roles por taller y extensión comercial

El rol y el estado activo se obtienen de `business_members`, nunca del perfil global ni de metadatos editables. Una persona puede ser propietaria en un taller y operadora en otro.

| Elemento | Regla |
| --- | --- |
| Propietario | Administra cuenta, trabajadores y configuración conforme a sus permisos |
| Operador | Realiza operaciones de taller sin facultades equivalentes de administración |
| Cupo de usuarios (extensión) | Se valida en servidor, también ante solicitudes concurrentes; no se aplica en el acceso inicial |
| Exceso del plan (extensión) | Ofrece cambio de plan; no cobra automáticamente |
| Precios y cantidades (extensión) | Se configuran comercialmente; no se deducen del número declarado en el formulario |
| Pagos del taller | Separados de la suscripción que paga el propietario por el software |

La matriz detallada de permisos y la distinción entre organización contratante y sucursal requieren sus contratos técnicos. El esquema de recepción no se utiliza como sustituto de un modelo de suscripción.

## 6. Contrato de integración

`AccessGateway.signIn` conserva la firma identificador/contraseña; para el adaptador real inicial, el identificador es exclusivamente un correo. Devuelve perfil y accesos autorizados. `signOut` cierra el acceso. El adaptador real utiliza Supabase Auth, `profiles` y `business_members`; la pantalla no verifica contraseñas por SELECT.

- El inicio por nombre de usuario queda fuera del acceso inicial; no se añade una consulta pública para resolverlo a correo.
- No almacenar correo duplicado, contraseña o hash de contraseña en `profiles`. Supabase Auth es propietario de las credenciales.
- El servidor obtiene identidad desde la sesión y comprueba pertenencia; no confía en metadatos editables del usuario.
- Tokens/sesión se almacenan con el mecanismo apropiado de la plataforma; nunca se guarda una contraseña para reconstruir el acceso.
- El negocio seleccionado no se recibe como una autorización suficiente.
- La configuración inválida o un error de red no activa otro adaptador como sustituto.
- Recuperación de cuenta, expiración/revocación y conservación de antecedentes forman parte del contrato de acceso real.

## 7. Verificación de acceso

| ID | Resultado requerido |
| --- | --- |
| A-01 | No existe entrada automática con otra identidad |
| A-02 | El correo autentica a la persona correcta; el nombre de usuario no funciona como identificador de login inicial |
| A-03 | Campos inválidos o credenciales incorrectas no abren Trabajos |
| A-04 | Cuenta sin membresía o inactiva no obtiene acceso al taller |
| A-05 | Un taller oculta el selector; varios muestran solo los autorizados |
| A-06 | Cerrar sesión impide recuperar pantallas privadas; conserva antecedentes |
| A-07 | Una captura se recupera únicamente bajo su actor y taller |
| A-08 | Un fallo de configuración/sesión no concede acceso alternativo |
| A-09 | Cada sesión lee solo su perfil; anónimos no lo leen y clientes no pueden escribir perfiles o asignarse roles |
| A-10 | Una cuenta sin perfil no abre el taller; una sin membresía puede consultar su perfil, no datos operativos |

Verificar mediante identidades Auth y registros persistidos, conforme a [verificación de BD](database-validation.md). Resultados y decisiones de integración en el plan técnico.

## 8. Perfil de usuario: contrato físico inicial

`public.profiles` representa a la persona, no al cliente del taller. Su identidad pertenece a Supabase Auth. Instalador propietario: [02_perfiles_acceso.sql](../sql/02_perfiles_acceso.sql).

| Columna | Tipo / nulabilidad | Regla |
| --- | --- | --- |
| `id` | `uuid`, PK, obligatorio | FK a `auth.users(id)`, sin UUID generado independiente; `ON DELETE RESTRICT` |
| `name` | `text`, obligatorio | 1–200 caracteres, sin espacios exteriores y con contenido no blanco |
| `username` | `text`, opcional y único | 3–40 caracteres ASCII en minúsculas; empieza por letra o número, admite después letras, números, `_`, `.` y `-`. Ausente se guarda como NULL, no cadena vacía |
| `created_at` | `timestamptz`, obligatorio | Valor inicial del servidor `now()` |
| `updated_at` | `timestamptz`, obligatorio | Valor inicial `now()`; una modificación administrativa actualiza también esta fecha |

- RLS habilitada. `authenticated` tiene únicamente SELECT de la fila cuyo `id = (select auth.uid())`; `anon` no tiene acceso. No hay escrituras desde la app ni trigger automático de alta.
- La PK indexa la consulta del perfil; la restricción UNIQUE indexa el nombre de usuario. No se añade otro índice idéntico.
- El alta inicial usa INSERT administrativo después de crear la cuenta Auth. La aceptación explícita de invitación puede crear el perfil propio mediante SQL24; no hay creación silenciosa por iniciar sesión ni un trigger de signup.
- El borrado restrictivo evita eliminación accidental de identidad con perfil/antecedentes. Retención y eliminación autorizada requieren su procedimiento; no se añaden cascadas.
- No hay columnas de contraseña, correo, rol global, plan o licencia. La foto y la edición autónoma del perfil requieren un recorrido posterior.

**Referencias técnicas:** [Auth con contraseña](https://supabase.com/docs/guides/auth/passwords), [datos de usuario y perfiles](https://supabase.com/docs/guides/auth/managing-user-data).

**Fuentes relacionadas:** [alcance](product-scope.md), [navegación](mobile-navigation.md), [datos](supabase-data-design.md) y [recepción](first-slice-contract.md).

## 9. Contrato técnico de equipo

SQL24 agrega `team_version` a membresías para control de concurrencia; no cambia versiones de trabajos. Invitaciones, recibos y auditoría viven en `private`. `work_tracking_team` no tiene acceso al esquema Auth ni permiso para cambiar roles, borrar perfiles o cuentas. Los clientes no escriben tablas ni consultan correos de otras cuentas.

Dos lectores privados y una aceptación privada privilegiada tienen ownership del instalador: el primero devuelve solo el correo confirmado de la identidad actual; el segundo comprueba propietario activo; la aceptación verifica destinatario/token antes de crear perfil propio y membresía de operador. Sus EXECUTE no son públicos y solo se conceden al rol interno. No se amplían permisos de Auth. Si el instalador no puede leer las columnas necesarias, la instalación se detiene sin conceder permisos adicionales. No utilizar `user_metadata` ni un correo del formulario como autorización. [`email_confirmed_at` y metadatos](https://supabase.com/docs/guides/auth/users).

| RPC | Contrato |
| --- | --- |
| `read_worker_team` | `{business_id}`; solo propietario activo; devuelve negocio, miembros con nombre/usuario/rol/actividad/versión e invitaciones sin token ni hash. |
| `write_worker_team` | Intención `{business_id,operation_key,action}`. `invite`: correo canónico y token hexadecimal aleatorio de 32 bytes. `revoke_invite`: ID y versión esperada. `deactivate`: ID de membresía y versión esperada. Devuelve `{ok,replayed,data:{kind,entry}}`. |
| `inspect_worker_invite` | `{token}`; sesión con correo confirmado actual; devuelve invitación y nombre del taller solo si corresponde al destinatario. Sin preview anónimo. |
| `accept_worker_invite` | `{token,operation_key,name,username}`; crea o conserva perfil propio y asigna/reincorpora operador; devuelve `{ok,replayed,data:{kind:'acceptance',invite,member}}`. |

- El token se genera con fuente criptográfica, nunca Math.random; la BD conserva únicamente SHA-256. El cliente guarda la intención de alta con token de forma protegida para recuperar el mismo enlace/reintento; no se publica en logs, evidencias ni listados.
- La clave idempotente y el hash de la solicitud garantizan mismo resultado para mismo intento y rechazan payload distinto. Revocación o emisor inactivo prevalecen sobre un replay de aceptación: no vuelven a conceder acceso. Una aceptación nueva no duplica membresía ni sobrescribe perfil existente.
- Retirar un operador es versionado y conserva historial. Reincorporar exige token nuevo y conserva ID de membresía/perfil. Aceptar un enlace destinado a otra persona, vencido, revocado o ya consumido por otra intención falla sin asignar acceso.
- Límite técnico de 1,000 invitaciones retenidas por taller para acotar el listado; no es un cupo comercial ni un plan. Se informa como límite operativo, no se cobra ni se elimina historial automáticamente.
- La credencial se crea mediante Supabase Auth, nunca SQL ni tabla de perfiles. Confirmación de correo, login y aceptación son pasos separados. La entrega automática de correo de invitación mediante Auth Admin API requeriría servidor secreto y está fuera de este corte; el enlace del taller se comparte manualmente.

Prueba SQL local modela las columnas de Auth en una BD desechable; no demuestra configuración de correo, expiración de JWT o sesiones reales de Supabase. UI, deep links y verificación Android se registran separadamente en el plan.

### Uso de Equipo

El propietario abre **Equipo del taller** desde Inicio, escribe correo del trabajador y dirección web publicada de Trabajos, y crea la invitación. Solo ve sus integrantes/invitaciones. El operador no recibe el menú de administración; el servidor comprueba permisos aunque se intente acceder por otra ruta.

El enlace utiliza fragmento `#worker-invite=…`, no query ni listado público. Solo se muestra el último enlace creado en ese dispositivo y cuando la consulta vigente lo identifica pendiente y no vencido. La dirección de desarrollo localhost solo sirve en esa computadora; una LAN, en esa red. Producción requiere la dirección HTTPS donde esté publicada esta misma app, sin credenciales/query/fragmento. No se abre ni se envía por crear la invitación; compartir es una decisión separada y no confirma envío/aceptación.

La captura local por propietario/taller conserva correo, dirección y solicitud congelada con token/clave. No guarda contraseña. Un autosave viejo no puede borrar o sustituir una intención pendiente. Tras respuesta incierta se recupera de almacenamiento antes de habilitar nuevas operaciones; confirmar conserva token/ID del último enlace. La revocación y el retiro de acceso requieren decisión explícita y la versión consultada. Cerrar una intención local no revierte efectos remotos; se pide comprobar el listado y se advierte que puede perderse un enlace cuya respuesta no llegó. Si se perdió el enlace, revocar la invitación y generar otra; no recuperar secretos desde un listado remoto.

Una captura presente pero vacía se considera ilegible y no se sustituye por un formulario vacío. Las escrituras y comparaciones congelan los datos al invocarse; la coordinación no garantiza exclusión entre procesos independientes.

### Aceptación por el trabajador

1. Abre el enlace en la dirección web de la app. También puede elegir **Tengo una invitación** y pegarlo. El fragmento se conserva localmente antes de quitarlo de la dirección visible; no concede permisos ni permite ver datos del taller.
2. Inicia sesión con el correo destinatario o elige **Crear mi cuenta**. El registro envía únicamente correo y contraseña a Supabase Auth; no guarda la contraseña en borradores ni crea roles desde metadatos. Usa entre 8 y 128 caracteres. Después revisa el correo de confirmación e inicia sesión. Una respuesta de registro no demuestra que sea una cuenta nueva: si ya existe, inicia sesión.
3. Con sesión validada, la app consulta la invitación antes de intentar abrir un taller. El servidor exige el correo confirmado actual, vigencia y emisor activo. No se necesita tener perfil o membresía previos. Se revisa nombre del taller y acceso de operador; el nombre es obligatorio y el usuario opcional. Si existe perfil, se conserva.
4. **Aceptar y unirme** guarda primero una intención con clave, token e IDs consultados. Solo confirma un resultado correspondiente a esa identidad, invitación y taller. Una respuesta incierta permite reintentar la misma intención. La captura de nombre/usuario se conserva por identidad; no se reutiliza una aceptación pendiente de otra cuenta.
5. **Abrir taller** aparece tras consultar aceptación vigente de esta cuenta. La entrada vuelve al lector protegido de membresías; un recibo local no autoriza acceso. Un enlace nuevo no reemplaza una aceptación anterior pendiente: se resuelve primero esta última. La limpieza condicional conserva un enlace posterior.

**Usar otra cuenta** conserva el enlace para iniciar sesión con su destinatario. **Liberar intento local** exige una decisión explícita y no revierte una aceptación remota. Si la captura no puede leerse, se informa y no se reemplaza por un estado vacío.

Los fallos de transporte al consultar, crear o aceptar invitaciones usan el error recuperable del servicio, sin propagar el detalle técnico del puerto. No confirman ni descartan una operación remota: la intención conserva su clave y datos para reintentar; los rechazos explícitos del servidor conservan su código y mensaje específico.

En web, los borradores sobreviven recargar la misma pestaña, no cerrarla; en Android usan almacenamiento protegido. Abrir automáticamente el enlace dentro de la app nativa requiere configurar y verificar asociación de dominio/esquema en una distribución propia; mientras tanto se puede pegar el enlace. La confirmación de correo depende de la configuración de Auth y su dirección publicada; este recorrido no cambia esa configuración ni procesa tokens Auth desde la URL.

### Reenvío de confirmación

Tras solicitar registro de propietario u operador aparece **Solicitar otro correo de confirmación**. Espera 60 segundos entre solicitudes; límites del servidor prevalecen. No vuelve a enviar contraseña ni pierde la invitación. Una solicitud aceptada no confirma entrega ni acceso. Configuración de SMTP/dirección publicada y pruebas de recepción real siguen en el plan operativo.
