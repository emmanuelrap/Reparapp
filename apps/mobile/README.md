# App Android y web de trabajos

**Stack:** Expo/TypeScript/React Native Paper, compartido entre Android y navegador.

| Modo explícito | Recorrido disponible |
| --- | --- |
| `supabase` | Bienvenida → correo/contraseña → perfil/accesos → taller → listado paginado/detalle con historial; restauración y cierre local |
| `demo` | Bienvenida → acceso ficticio → Trabajos → Nuevo trabajo/detalle, con guardado local separado |

La configuración vive en `.env.local`, ignorado por el repositorio; guía en [conexión Supabase](../../docs/supabase-connection.md). La identidad Auth sola no autoriza el taller: la consulta requiere protección/permisos instalados; las escrituras reales siguen pendientes. No hay sustitución automática por registros ficticios. Cámara, pagos, garantías, cambios de estado y mensajes aún no están implementados.

## Ejecutar en la PC

Con las dependencias y .env.local preparados como indica la sección Android:

```powershell
Set-Location C:\desarrollo\automatizacion\apps\mobile
npm run web -- --port 8081
```

Abrir [http://localhost:8081/](http://localhost:8081/) **en la misma PC** y mantener el servidor encendido. Si ya hay un servidor de esta app en 8081, no iniciar otro: abrir esa URL. Si otro programa ocupa el puerto, resolverlo sin terminar procesos ajenos.

Las dependencias web se instalaron con el comando compatible de [Expo web](https://docs.expo.dev/workflow/web/). La raíz solicitada por un navegador sirve HTML; los clientes nativos siguen recibiendo el manifiesto Expo. Ver JSON no prueba que la interfaz esté funcionando.

Esta es la misma app del operador para administrar el recorrido disponible desde PC, **no un panel global de negocios, roles nuevos ni V1 completa**. Tampoco es una PWA instalable: no se agregó manifest/service worker, instalación, despliegue o sincronización.

- Usar localhost: la recepción web necesita un contexto seguro para la criptografía. HTTP mediante una IP LAN no equivale a localhost ni es una ruta de guardado acreditada.
- El almacenamiento web pertenece al navegador/perfil/origen; cambiar puerto, usar otro navegador o Android no comparte registros. En `demo`, la recarga conserva datos pero requiere entrar otra vez; en `supabase`, se restaura y valida la sesión antes de consultar accesos. No hay enlaces profundos a trabajos.
- Operar una sola pestaña activa de la demo. La cola de escritura es del proceso, no un bloqueo entre pestañas/dispositivos; no se garantiza edición concurrente web.
- Borrar datos del sitio o usar navegación privada puede perder la demo. No es respaldo ni admite datos personales reales.

## Ejecutar en Android

Desde PowerShell:

```powershell
Set-Location C:\desarrollo\automatizacion\apps\mobile
npm ci
if (-not (Test-Path -LiteralPath '.env.local')) {
  Copy-Item -LiteralPath '..\..\.env.example' -Destination '.env.local'
}
npm start
```

La configuración local ya se preparó en esta máquina; la copia solo hace falta en otra instalación. No sobrescribir un archivo .env.local existente. Usar **Expo Go compatible con SDK 57**, desde el mismo Wi-Fi y escanear el QR. Si la versión instalada no es compatible, detenerse y acordar la instalación/build de desarrollo adecuado; no contratar EAS ni compilar/publicar por inferencia. Véanse [crear proyecto Expo](https://docs.expo.dev/get-started/create-a-project/) y [entorno Expo](https://docs.expo.dev/get-started/set-up-your-environment/).

Este comando inicia el servidor de desarrollo, compartido con la vista web cuando están instaladas sus dependencias. No es un APK ni una publicación en la tienda.

## Verificar el acceso real

Con `EXPO_PUBLIC_DATA_MODE=supabase`, reiniciar Expo y abrir Iniciar sesión. Introducir el correo y contraseña de una cuenta confirmada de Supabase Auth. No usar las cuentas locales del apartado siguiente.

Aplicar manualmente el [SQL incremental de lectura](../../sql/04_lectura_protegida.sql) conforme a su guía si la base usa 00. No repetir 00 ni aplicar 01/02 encima. Sin permisos, la pantalla explica el bloqueo y ofrece reintento; con perfil y membresía activa, muestra listado real o selección de talleres.

Probar: un taller sin selector; varios con selección; cuenta sin perfil; cuenta sin acceso activo; listado vacío; listado y detalle de registros persistidos; actualización y paginación; logout y reabrir. Verificar acceso cruzado/inactivo y escrituras directas denegadas desde la API, no solo desde la pantalla. La creación/edición de trabajos reales sigue pendiente.

Las sesiones nativas usan SecureStore; web usa el almacenamiento del SDK en el origen. Estas comprobaciones en plataforma y contra Auth real siguen pendientes de ejecución: los tests con un puerto simulado no las acreditan.

## Probar el recorrido local (`demo`)

1. Abrir Iniciar sesión desde bienvenida. Usar `propietario` o `propietario@taller.test` y contraseña pública `prueba123`. Es acceso local de prueba: no uses contraseñas reales. «Datos para probar» muestra las cuentas disponibles; contrato en [Acceso y alta](../../docs/access-and-onboarding.md).
2. Abrir Nuevo trabajo. Escribir nombre ficticio, vehículo reconocible y motivo; opcionales pueden quedar vacíos.
3. Guardar y leer el detalle: cliente/vehículo correctos, estado Nuevo y evento de recepción. Volver a Trabajos y buscarlo.
4. Crear otro trabajo con cliente y vehículo guardados. Distinguir los dos homónimos mediante contexto/ficha.
5. Escribir una captura, esperar la confirmación local del borrador y volver sin guardar. Cerrar sesión, entrar de nuevo y verificar recuperación.
6. En web, recargar: bienvenida, login y datos conservados. En Android, cerrar/reabrir y comprobarlos; esta validación nativa sigue pendiente.
7. Cerrar sesión y entrar como `operador.b` (misma contraseña pública): solo muestra B y su borrador, sin mezclar A. `operador` entra a A con su borrador independiente. No hay controles de impersonación; un solo taller no muestra selector. Esto demuestra comportamiento local, **no Auth/RLS real**.

**Guardado local no es respaldo:** AsyncStorage no está cifrado y esta demo no admite datos personales reales. Desinstalar/borrar almacenamiento puede perder registros. No hay sincronización, exportación, resguardo ni notificaciones de fondo.

Una captura se conserva después de un breve debounce; salir por navegación espera su escritura. Cierre forzado antes de la confirmación puede perder los últimos caracteres. Antes de crear un efecto se guarda el payload normalizado con la clave de intención. Si se pierde una respuesta, reintentar conserva ese payload y recupera el resultado; no se anuncia guardado por tener solo un borrador.

Descartar pide confirmación con un diálogo Paper común a web/Android. «Conservar» cancela el descarte; «Descartar» borra solo la captura, no el trabajo ya registrado. Se bloquean escritores nuevos y se drenan escrituras pendientes antes de retirar el borrador. «Ver detalle» permite abrir la ficha con teclado; los campos tienen nombres accesibles explícitos. Esto no acredita todavía una auditoría completa de accesibilidad.

## Verificación automática

```powershell
npm run typecheck
npm test
npx expo install --check
```

Son pruebas de tipos, lógica local y servicio Auth con un puerto de prueba. No prueban teclado, cámara, TalkBack, gestos, AsyncStorage nativo, Supabase o RLS. La evidencia vigente vive en el [plan](../../docs/implementation-plan.md).

## Encontrar el código

| Ruta | Responsabilidad |
| --- | --- |
| App.tsx | Providers, tema del sistema, selección explícita del modo y navegación nativa |
| src/ui/ | Trabajos, recepción, detalle y componentes Paper |
| src/ui/AccessContext.tsx, WelcomeScreen.tsx y LoginScreen.tsx | Navegación pública, formulario y ayuda de prueba |
| src/domain/access.ts y src/data/local-access.ts | Contrato de acceso y adaptador ficticio; identidad solo en memoria |
| src/domain/types.ts y request.ts | Tipos compartidos, validación estricta y normalización |
| src/domain/draft.ts | Borrador por identidad/negocio y payload pendiente |
| src/data/supabase-client.ts y supabase-auth.ts | Cliente SDK, almacenamiento de sesión y servicio Auth sin permisos de taller |
| src/ui/SupabaseAuthApp.tsx y WorkshopApp.tsx | Sesión, gate de perfil/accesos, menú, listado y detalle reales |
| src/data/workshop-read.ts y supabase-workshop-port.ts | Consultas de lectura, validación de relaciones/tenant y transporte SDK |
| src/ui/components.tsx y useRemoteResource.ts | Botones, estados y tarjetas compartidos; cargas cancelables por recurso |
| src/data/demo-repository.ts | Adaptador demo; snapshot y recibo en una escritura serializada |
| src/data/seed.ts | Lectura del fixture canónico, sin copiarlo |
| src/config/data-mode.ts | Configuración explícita, sin fallback silencioso |
| metro.config.js | Permite resolver el fixture fuera de la raíz móvil |

El adaptador futuro de Supabase implementará el contrato de recepción, no copiará esta simulación como backend. El snapshot de demo no es seed SQL y sus recibos no son transacciones de Postgres.

## Continuar con IA

Leer [AGENTS.md del proyecto](../../AGENTS.md) y su workflow. Contrato propietario: [recepción](../../docs/first-slice-contract.md). Navegación: [M-01/M-02/M-03](../../docs/mobile-navigation.md). Configuración: [guía de conexión](../../docs/supabase-connection.md). Hay versiones fijadas en package-lock.json; los iconos/assets de arranque son placeholders de la plantilla Expo, no identidad de marca. Se conserva su aviso de licencia en LICENSE.expo-template.txt; no se definió una licencia pública para el código propio.
