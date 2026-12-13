# Verificación de procesos en PostgreSQL

**Objetivo:** comprobar los contratos con registros persistidos en Supabase, utilizando las tablas y restricciones del sistema. Las respuestas en memoria no acreditan persistencia, permisos o transacciones.

## 1. Preparación de registros

1. Identificar el proyecto y conservar una recuperación comprobable si contiene información previa.
2. Aplicar únicamente los archivos SQL correspondientes al recorrido que se verifica, siguiendo la guía de instalación.
3. Gestionar las cuentas desde Supabase Auth y obtener sus identidades existentes; no insertar manualmente contraseñas o filas arbitrarias en `auth.users`.
4. Registrar el perfil propio con el UUID de Auth, negocio y membresías mediante la ruta administrativa, con zona horaria y permisos explícitos. Respetar el [contrato de perfiles](access-and-onboarding.md#8-perfil-de-usuario-contrato-físico-inicial); el perfil no contiene contraseña ni rol.
5. Preparar clientes, vehículos y demás antecedentes mediante **INSERT normales en las tablas de dominio**, respetando FKs, campos obligatorios y auditoría. No usar UUID de usuarios inexistentes o registros de otro taller.
6. Comprobar por SELECT los valores efectivamente almacenados y conservar las referencias necesarias para las verificaciones posteriores.

Los INSERT de preparación se ejecutan como administración en el destino identificado. No se conceden escrituras directas a `authenticated` para facilitar esta tarea; el acceso ordinario de la app utiliza las operaciones del contrato.

## 2. Qué verifica cada vía

| Vía | Qué comprueba | Qué no demuestra por sí sola |
| --- | --- | --- |
| INSERT/UPDATE administrativos | Tipos, CHECK, FKs, unicidad y preparación de antecedentes | Autorización de un operador o RLS |
| SELECT administrativo | Filas y relaciones almacenadas | Que otra identidad no pueda acceder |
| Consulta/API con sesión de usuario | Acceso efectivo por membresía y RLS | Integridad de una operación compuesta todavía no invocada |
| RPC de recepción/edición | Transacción, actor, versión, eventos y recibo | Cámara, compartir o uso de teclado Android |
| Recorrido en la app conectada | Integración de captura, guardado y consulta | Todos los casos de permisos/concurrencia sin ejecutarlos |

## 3. Orden de verificación

```mermaid
flowchart TD
    A["Instalar el contrato del recorrido"] --> B["Preparar identidades y accesos"]
    B --> C["INSERT de antecedentes en las tablas"]
    C --> D["Consultar restricciones y relaciones"]
    D --> E["Ejecutar operaciones con sesiones de usuario"]
    E --> F["Reintento, conflicto y acceso entre talleres"]
    F --> G["Confirmar el recorrido desde la app"]
    G --> H["Registrar resultados técnicos"]
```

### Recepción

- Ejecutar con cliente/vehículo nuevos y existentes; verificar trabajo, extensión, evento y recibo.
- Reenviar la misma operación, incluso en paralelo; verificar un efecto único.
- Cambiar el contenido conservando la clave: debe producir conflicto, no otra recepción.
- Usar una referencia de otro taller: debe rechazarse sin revelar sus datos.
- Provocar un fallo controlado: no deben quedar filas parciales de la operación.

### Edición

- Guardar con versión vigente y verificar actualización/evento.
- Guardar con versión antigua: conservar el cambio previo y señalar conflicto.
- Guardar sin cambios: no producir versión o evento adicionales.
- Recuperar una respuesta perdida: la misma intención devuelve el resultado autorizado.

### Acceso

- Verificar identidad activa de A, activa de B, inactiva, sin membresía y anónima.
- Consultar también fuera de los filtros de pantalla, mediante la API.
- Confirmar denegación de escritura directa y de lectura de recibos privados.
- Con sesiones de dos personas, consultar `profiles` sin filtro y por el UUID ajeno: solo la fila propia es visible. La sesión anónima no tiene lectura; INSERT/UPDATE/DELETE de cliente están denegados.
- Comprobar que una cuenta sin perfil no abre el taller; una cuenta con perfil sin membresía puede leer su perfil, pero no el dominio. Desactivar una membresía conserva el perfil y deniega los datos de ese taller.
- Verificar login por correo y contraseña, rechazo del nombre de usuario como identificador y ausencia de controles de licencia en el acceso inicial. Un SELECT administrativo no acredita estos casos.

**Casos completos:** R-01 a R-12 del [contrato de recepción](first-slice-contract.md) y los [escenarios funcionales](acceptance-scenarios.md). El resultado de cada ejecución se registra en el [plan técnico](implementation-plan.md).

## 4. Seguridad y conservación

- Los registros de validación están realmente en la base y se someten a sus restricciones; no son una fuente alternativa de la app.
- Mantenerlos aislados de la operación comercial. Nunca borrar o resetear una base para repetir la verificación sin identificar datos afectados y recuperación.
- No guardar credenciales, información personal o comprobantes de clientes en el repositorio, el chat o la evidencia compartida.
- Preparar registros no envía mensajes, carga archivos o ejecuta cobros automáticamente.
- Cuentas Auth, registros de dominio y objetos de Storage tienen mecanismos y verificaciones distintos; un INSERT de cliente no crea una cuenta o un archivo.

## Recepción conectada

### Comprobación desde la app después de SQL 05

1. Iniciar sesión con la cuenta provisionada; entrar al taller autorizado.
2. **Nuevo trabajo**: nombre, descripción del vehículo y motivo. Guardar; comprobar detalle, cliente, vehículo y evento de recepción. Volver a Trabajos y actualizar: una recepción, no dos.
3. Crear otra recepción eligiendo cliente y vehículo **Guardados**. Buscar por nombre/teléfono y descripción/placa; comprobar IDs y que las fichas originales no cambian.
4. Capturar datos, volver y abrir Nuevo trabajo: recuperar la captura. Recargar en la misma pestaña conserva el borrador web. Cerrar la pestaña no; en Android, comprobar cierre/reapertura por separado.
5. Interrumpir conexión después de enviar, sin cambiar datos. Restaurarla y reintentar la misma intención: mismo trabajo/IDs y un evento; la respuesta perdida no crea otra recepción. No limpiar almacenamiento mientras haya resultado incierto.
6. Con otra cuenta/no miembro/inactivo, comprobar denegación de consulta y RPC; referencias de otro negocio no producen filas parciales. `anon` no puede llamar RPC y `authenticated` no tiene INSERT/UPDATE/DELETE directo.
7. Verificar en sesiones concurrentes la misma clave/payload y un payload distinto; comprobar unicidad de recibo, rollback y conflicto. El acceso actual también se revalida al recuperar un recibo.

El [contrato y casos R](first-slice-contract.md#7-verificación-del-contrato-en-base-de-datos) es la fuente de efectos esperados. No insertar fallos artificiales en un entorno operativo: el fallo de evento del harness siguiente solo existe en su base desechable.

### Harness local de PostgreSQL

[check_reception_runtime.mjs](../sql/tests/check_reception_runtime.mjs) ejecuta 00, 04, 05 y 06 en PostgreSQL en memoria mediante PGlite; recrea **Auth como fixture local** y un instalador `postgres` **sin SUPERUSER**; el superusuario del bootstrap queda separado. El esquema auth pertenece a otro rol: el instalador tiene USAGE pero no puede delegarlo. Incluye regresión del error 42501, reparación 06 sin conceder acceso al esquema y conservación de recibos anteriores al parche. No conecta Supabase, no contiene credenciales y no acredita JWT/API/Android o concurrencia entre conexiones. Herramienta separada, ignorada, sin dependencia nueva de la app:

```powershell
# Desde la raíz del repositorio; opcional para desarrollo, no para instalar SQL en Supabase.
npm install --prefix .atl/reception-pg-runtime --no-audit --no-fund --save-exact @electric-sql/pglite@0.5.8
node sql/tests/check_reception_runtime.mjs
```

Incluye regresión del orden de grants (la variante antigua falla y se revierte; la corregida instala sin superusuario), recepción mínima, replay normalizado, conflicto, rechazo de payload inválido, rollback de referencias/fallo de evento, operador, acceso cruzado, grants privados, revocación y archivo de referencias. Los resultados observados y pendientes pertenecen al plan técnico.


### Cliente y vehículos asociados

Tras SQL 07, verificar con sesiones reales:

1. Crear cliente con vehículo nuevo: comprobar vehicles.customer_id y el vínculo histórico del trabajo.
2. Recibir un segundo vehículo para el mismo cliente. Seleccionar el cliente otra vez: proponer el último recibido y permitir escoger el otro.
3. Cambiar cliente: no mostrar ni conservar el vehículo anterior. Cliente sin carros: abrir captura de vehículo nuevo.
4. Recuperar un borrador con elección manual o intención pendiente: no cambiar automáticamente el carro ni la clave.
5. Rechazar RPC con vehículo de otro cliente del mismo taller; sin clientes/trabajos/recibos parciales. Probar cliente/vehículo de otro taller y ausencia de acceso a la vista por anon.
6. Comprobar migración: un solo cliente histórico se asocia; varios o sin historial quedan NULL y se revisan explícitamente. No cambian jobs, vínculos o recibos. Una reasignación administrativa no reescribe visitas anteriores ni invalida el replay autorizado de una ya guardada.

El harness local contiene estos controles de BD con fixture Auth. La prueba de selección en UI/JWT/PostgREST y Android debe ejecutarse por separado; las pruebas de funciones puras no acreditan el clic de pantalla.

## Servicios e insumos

Después de SQL08, con cuenta y trabajo propios:

1. Abrir detalle y agregar servicio «Cambio de aceite», precio250, con opción de catálogo solo si es propietario. Guardar; comprobar línea, evento y total250. Motivo de recepción permanece intacto.
2. Agregar otro servicio desde la plantilla; modificar copia a otro precio/cobertura y comprobar que catálogo conserva los valores anteriores.
3. Agregar insumo Aceite,4.5litros, costo interno50, precio unitario99.01, tienda/fecha de compra y estadoUtilizado. Su importe debe ser445.55; costo interno no modifica importe al cliente.
4. Agregar línea sin precio y otra con0; solo la primera señala pendiente. No aparecen pagos ni un saldo inferido.
5. Capturar parcialmente, volver y abrir detalle/recargar; conserva borrador. Si falla almacenamiento, no debe enviarse. Si se pierde respuesta del RPC, reintentar idéntica intención conserva item_id y un solo evento/línea; nunca reintentar cambiando clave para arreglar un resultado incierto.
6. Cuenta operadora puede usar plantilla, no crear otra; otra cuenta/taller o membresía desactivada no leen líneas ni invocan cambios. Escritura directa y acceso anónimo deben fallar.
7. Verificar Android: teclado, scroll, letras grandes, TalkBack, confirmación al descartar. Compra inicia garantía de pieza; mano de obra sigue pendiente de entrega efectiva, no se muestra vencimiento inventado.

Estos pasos requieren sesiones reales; el harness PostgreSQL local no los da por aprobados. SQL08 no inserta registros de ejemplo automáticamente.

## Recepción con servicios solicitados

- Aplicar09 sobre08 y revisar flags finales; no reinstalar archivos previos.
- Recibir con dos servicios (uno sin precio, otro en0); motivo intacto, versión1 y un evento recibido; ambas líneas requested.
- Reintentar misma intención: mismos IDs/trabajo/líneas. Cambiar lista con misma clave: conflicto sin duplicados.
- Plantilla de otro taller, más20 o estado impuesto: rechazo completo, sin cliente/carro/trabajo/recibo parcial.
- Borrador parcial y petición pendiente conservan servicios tras regreso/reinicio. Captura antigua sin servicios sigue válida.
- SQL08 add_job_item conserva contrato y crea performed, nunca sobrescribe una solicitud. UI presenta grupos e importes con advertencia de no ejecución.
- Comprobar sesión real, teclado Android y permisos revocados aparte del harness local; los resultados de PostgreSQL desechable no acreditan PostgREST/Auth real.

## Edición y ejecución de servicios

- Instalar10 sobre09 con los flags de la guía. Solicitud→realizado conserva UUID y número de líneas; evento/versiones cambian una vez.
- Guardar misma intención nuevamente devuelve recibo original incluso si luego cambia servicio/trabajo. Membresía revocada no recupera recibo.
- Mismos datos con nueva intención: no-op sin evento/versiones. Versión vieja: rechazo sin sobrescribir; otro servicio no invalida versión de esta línea.
- Plantilla intacta, garantía sin inicio efectivo. Material, otro taller, campos inmutables, inversión de estado, trabajo entregado/cancelado y acceso anónimo rechazados.
- Falla del evento revierte línea, trabajo y recibo. Respuesta perdida en app conserva borrador congelado; recarga/dispositivo mantiene actor/taller/trabajo aislados.
- Verificar confirmación de realizado, reemplazo explícito ante conflicto y teclado/TalkBack Android con sesión real. El harness local no acredita UX ni JWT/PostgREST remoto.
