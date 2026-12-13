# Integración con Supabase

**Responsabilidad:** configuración del cliente y secuencia de integración. El [contrato de recepción](first-slice-contract.md) define tablas, operaciones y permisos; el [plan técnico](implementation-plan.md) conserva el inventario disponible.

## 1. Requisitos de conexión

| Componente | Requisito |
| --- | --- |
| Base de datos | Archivos SQL del recorrido aplicados y comprobados |
| Identidades | Cuentas administradas mediante Supabase Auth |
| Accesos | Membresías activas del negocio, referenciando identidades existentes |
| Operaciones | RPC de recepción/edición y sus permisos transaccionales |
| Aplicación | Cliente Auth, manejo de sesión y adaptador Supabase implementados |
| Configuración | URL y clave publishable del mismo proyecto |
| Verificación | Persistencia, reintento y aislamiento comprobados con sesiones |

**Pegar una URL y clave no sustituye estos componentes.** El instalador inicial contiene tablas y lecturas, no el recorrido completo. Consultar la [guía SQL](../sql/README.md) antes de aplicar archivos.

## 2. Variables del cliente

La configuración pública del cliente utiliza referencias directas `process.env.EXPO_PUBLIC_...`.

| Variable | Valor para la integración |
| --- | --- |
| `EXPO_PUBLIC_DATA_MODE` | `supabase` |
| `EXPO_PUBLIC_SUPABASE_URL` | URL del proyecto elegido |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publishable del mismo proyecto |

La plantilla está en [`.env.example`](../.env.example). El archivo local de la aplicación es `.env.local`; conservar sus otras variables al configurarlo. El modo `supabase` admite una primera etapa de autenticación sin operaciones del taller; el recorrido completo requiere todos los componentes de la sección anterior. Se admite `EXPO_PUBLIC_SUPABASE_KEY` como alias de la clave del tutorial; si ambas están presentes, prevalece `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

Las variables `EXPO_PUBLIC_` son visibles en el paquete. No contienen contraseñas de BD, tokens administrativos, claves secret/service_role o claves de IA. Sesión y permisos RLS delimitan el acceso; una clave publishable no concede pertenencia a un taller.

### Autenticación del cliente

El cliente inicia sesión por correo/contraseña, restaura la sesión y permite cerrarla en el dispositivo actual. La restauración consulta `getUser()` antes de mostrar una identidad; una sesión guardada no prueba acceso a un taller. Errores de conexión o almacenamiento bloquean la restauración con reintento explícito, sin entrar al modo local.

- **Android:** sesión persistida mediante Expo SecureStore; no se guardan tokens en AsyncStorage. Un fallo del almacenamiento seguro se muestra como fallo de acceso, sin almacenamiento alternativo. Validar el ciclo en el dispositivo, incluyendo respuestas de sesión grandes.
- **Navegador:** almacenamiento predeterminado del SDK en el origen del sitio. No es una cookie HttpOnly; proteger el cliente frente a scripts no confiables y cerrar sesión en equipos compartidos.
- **Eventos:** el listener Auth no espera llamadas al SDK dentro del callback; la validación ocurre fuera del bloqueo del evento. En nativo, el refresco automático sigue el estado activo de la app.
- **Salida:** cierre local de sesión; no promete cerrar sesiones de otros dispositivos.

Después de validar Auth se consulta el perfil propio y las membresías activas con su negocio. Un taller entra directamente al listado; varios requieren selección explícita. Perfil ausente, lista de accesos vacía, permisos faltantes y errores de red son estados diferentes, sin talleres alternativos. Las cuentas locales y su autocompletado solo pertenecen al modo `demo`.

La lectura requiere [04 incremental sobre 00](../sql/README.md#habilitar-consulta-desde-la-app-después-de-00), ejecutado manualmente, o la alternativa protegida correspondiente. Si los permisos siguen cerrados, la app muestra el bloqueo de configuración y permite reintentar/cerrar sesión; no convierte esa respuesta en una lista vacía.

### Consulta del taller

El adaptador compartido limita cada lectura SELECT y RPC a 30 segundos y propaga la cancelación. Recupera el control aunque el transporte ignore el aborto, sin adoptar una respuesta tardía ni reintentar automáticamente. En una escritura, un plazo agotado **no prueba rollback**: conservar la intención pendiente y reintentar los mismos datos/clave mediante el recorrido existente; no crear otra operación.

Recepción, conceptos, pagos, estados y catálogos utilizan ese mismo puerto, sin temporizadores independientes en el componente raíz. Las comprobaciones de actor y lecturas de restauración de sesión también tienen un plazo de30s; agotarlo no autentica desde la copia local ni cierra otra sesión. Medios mantiene su límite de60s y errores propios, incluyendo listado y cancelación. No se aplica un reintento automático de contraseñas, altas o recuperación de credenciales.

`WorkshopReader` implementa una superficie asíncrona de **lectura**, sin fingir que implementa la interfaz síncrona de la recepción local. Comparte `JobDetail`/`JobPage` y sus relaciones; RPC de escritura y captura real son otra unidad. Sus operaciones son perfil/accesos, listado y detalle con eventos.

- Selección de taller en memoria, sin recordar uno ajeno tras cambiar de persona. Cerrar sesión desmonta navegación privada. El selector aparece únicamente con varios accesos.
- Cada consulta de trabajos vuelve a comprobar perfil/membresía; la autorización efectiva la aplica RLS en el servidor, no el filtro de la pantalla ni JWT metadata.
- Lista de 20 trabajos, orden `created_at DESC, id DESC`, cursor con ambos campos y controles Anterior/Siguientes. Actualizar reinicia la primera página. No hay búsqueda/filtros remotos en esta unidad.
- Detalle vuelve a consultar el trabajo y eventos del mismo taller/trabajo. Fechas mostradas en la zona horaria del negocio. Los seis estados del esquema se muestran con una etiqueta común; no se implementan transiciones.
- Consultas canceladas al desmontar o sustituir el recurso. Las respuestas antiguas no actualizan otro taller. Caché solo en memoria; un error de red puede conservar la página anterior con aviso y reintento. Errores de acceso o datos incoherentes retiran el contenido; revalidar accesos nunca usa caché como autorización.
- Paginación de accesos/historial superior a 100 talleres/200 eventos requiere otra unidad; se rechaza el resultado excedido, sin truncarlo silenciosamente. Son límites técnicos, no cupos comerciales.
- La app no genera perfiles, trabajos, permisos o datos ficticios para rellenar respuestas vacías. No incluye operación offline, sincronización ni notificaciones de cambios de membresía en tiempo real.

Después de cambiar variables/dependencias, reiniciar Expo y recargar la app. No guardar una contraseña de usuario en variables públicas. Verificar primero una cuenta existente y confirmada: entrar, recargar/reabrir, cerrar sesión y comprobar que ya no se muestra la identidad. Repetir sin conexión y con contraseña incorrecta.

## 3. Secuencia de integración

1. Identificar el proyecto Supabase destinado a la aplicación y examinar la estructura existente.
2. Aplicar los SQL completos en el orden indicado por su guía, sin borrar objetos para forzar instalación.
3. Gestionar cuentas mediante Auth y provisionar negocio, zona horaria y accesos explícitos.
4. Preparar antecedentes mediante INSERT en las tablas, según [verificación de BD](database-validation.md).
5. Configurar cliente/sesión y adaptador del contrato en la app.
6. Rellenar URL/clave publishable y seleccionar `supabase`, sin publicar credenciales.
7. Verificar recepción → consulta → edición y casos de acceso/reintento desde la API y la app.
8. Registrar versiones de archivos, destino y resultados en el plan técnico.

La aplicación conserva captura ante fallo de red y no anuncia un guardado no confirmado. Un fallo de integración no redirige silenciosamente a almacenamiento alternativo.

## 4. Ejecución manual y seguridad

La ejecución de SQL corresponde al usuario en su propio panel. No necesita vincular su cuenta Supabase a una sesión compartida de Codex o proporcionar credenciales en el chat.

- Examinar destino y contenido antes de aplicar cualquier archivo.
- Mantener recuperación comprobable de una base que ya contenga registros.
- No exponer el schema `private` en Data API.
- No habilitar INSERT/UPDATE públicos para compensar una RPC ausente.
- No copiar identidades de una fuente local a tablas internas de Auth.
- No mover registros entre entornos sin una operación definida y autorizada.

## 5. Verificación de integración

| Caso | Resultado requerido |
| --- | --- |
| Configuración inválida | Error visible; sin acceso alternativo |
| Recepción mínima | Cliente/vehículo/trabajo/evento coherentes y persistidos |
| Misma intención reenviada | Mismo efecto, sin registros duplicados |
| Otro taller, anónimo o membresía inactiva | Acceso denegado por API/RLS |
| Respuesta perdida | Captura conservada y recuperación con la misma clave |
| Edición concurrente | Conflicto explícito, sin reemplazo silencioso |
| Cierre de sesión | Retira acceso privado sin mezclar capturas o antecedentes |
| Android y navegador | Sesión/recorrido verificados en cada plataforma |

Los casos R-01 a R-12 del contrato concretan la verificación. La evidencia real está en el plan técnico.

**Referencias:** [Auth para React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native), [claves API](https://supabase.com/docs/guides/getting-started/api-keys), [variables Expo](https://docs.expo.dev/guides/environment-variables/).

## Captura y guardado de recepción

La app consulta fichas activas del taller y envía `receive_job(p_request)`; la identidad proviene de Auth, nunca del formulario. Requiere SQL 04 para lectura y SQL 05 para escritura transaccional, siguiendo la [guía SQL](../sql/README.md#habilitar-nuevo-trabajo-un-solo-query-adicional). Búsquedas con espera de 300 ms, cancelación y límite de 50 coincidencias; indicar truncamiento y refinar búsqueda, no elegir una ficha por homónimo.

- Borrador separado por modo, persona y negocio. Android: SecureStore con bloques Unicode pequeños y un puntero final; no almacenar datos privados en AsyncStorage. Web: `sessionStorage`, conserva recargas de la misma pestaña pero **se pierde al cerrar esa pestaña**. No es respaldo ni cola offline general.
- Guardar primero la intención exacta en almacenamiento local y después enviar. Mientras el resultado sea incierto, congelar datos y mantener la misma clave/payload. Timeout de la RPC a 30 segundos significa respuesta incierta, no rollback confirmado.
- Limpiar el borrador solo tras respuesta válida y abrir el detalle por ID. Si falla esa limpieza, reintentar recupera el mismo recibo. Validación/referencia rechazada permite corregir sin crear restos; conflicto no se reemplaza silenciosamente.
- Una renovación válida de token de la misma persona no reinicia el formulario. Cambio de identidad o validación fallida retira contenido privado. Volver/cambiar contexto conserva borrador de su persona/taller; otra identidad no lo recupera.
- SecureStore: bloques parciales o antiguos pueden quedar cifrados ante interrupción/limpieza fallida; no se consideran confirmación y no se borran si la escritura del puntero es incierta. Recuperar exige manifiesto y bloques completos. Desinstalar, limpiar datos o cerrar pestaña web elimina la garantía de recuperación local.

El formulario no confirma persistencia por apariencia. Verificar detalle/lista, recibo y evento según [verificación](database-validation.md#recepción-conectada).

## Precarga de acceso local de desarrollo

En navegador **localhost** y compilación de desarrollo, LoginScreen puede completar la cuenta ficticia existente. No inicia sesión por sí solo y no reemplaza campos que el usuario ya editó. Contraseña oculta, validación y botón Iniciar sesión conservados.

El archivo privado `apps/mobile/.dev-login.json` está ignorado y no se importa en la app. Solo el middleware del servidor Metro lee ese archivo; responde en `/__dev/login-defaults` a solicitudes GET desde loopback y origen local, sin caché. Nunca copiarlo a fixtures, snapshots, memoria, exportaciones o un servidor público. No usar aquí cuentas personales ni datos reales.

La app no solicita valores en producción, modo local/demo ni navegación desde LAN/dominio remoto. Fallo/ausencia del archivo mantiene login manual sin mensajes con credenciales. Metro debe reiniciarse tras modificar su configuración de middleware. Esto no crea usuarios, cambia contraseñas Auth ni prueba autenticación: la cuenta utilizada conserva la contraseña configurada originalmente en Supabase.
