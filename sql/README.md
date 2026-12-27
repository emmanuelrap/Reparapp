**QA15/10 cerrado:** SQL01/02 de acceso/límites ya preparados/aplicados y ciclo conectado completado. **No repetirlos** ni reinstalar para volver a probar. [Cierre y ledger](../.atl/goal-acceso-limites-20261015/CIERRE-REAL.md); los apartados QA siguientes documentan su uso histórico, no otra ejecución pendiente.

## QA: semilla de acceso y límites, autorizada para el ciclo aislado15/10

[02_preparar_fixtures.sql](qa/acceso-limites-20261015/02_preparar_fixtures.sql) prepara únicamente los datos ficticios delimitados tras preflight y altas Auth humanas. **No ejecutar sin autorizar los efectos y la delegación temporal internos** descritos en [PREPARACION-QA](../.atl/goal-acceso-limites-20261015/PREPARACION-QA.md). No es instalador, no crea usuarios Auth ni cobra. Roles de API/RLS/funciones y registros previos se conservan; colisión o repetición rechaza, no borrar para reinstalar.

## QA: preflight de acceso y límites, solo lectura

Para el corte QA15/10 autorizado a preparar en el Supabase actual, ejecutar en consulta nueva como postgres [01_preflight_solo_lectura.sql](qa/acceso-limites-20261015/01_preflight_solo_lectura.sql). **No es una migración ni sustituye/repite instalaciones anteriores.** Consulta requisitos y siete cuentas de prueba esperadas; devuelve etiquetas/conteos/booleanos, no contraseñas, tokens, correos ni UUID. No crea usuarios, negocios, planes o membresías, no modifica configuración/grants y no cobra. Guía de preparación y límites en [PREPARACION-QA](../.atl/goal-acceso-limites-20261015/PREPARACION-QA.md). Si faltan objetos o identidades, compartir diagnóstico; no reinstalar ni ampliar permisos para hacerlo pasar.

## Actualización: cobro con Mercado Pago y prueba de 7 días

Con SQL21, SQL33, SQL34 y SQL35 instalados, ejecuta completo **una sola vez** [38_cobro_mercado_pago.sql](38_cobro_mercado_pago.sql), como `postgres`, primero en un proyecto de pruebas. Resultado: `prices_ready=true`, `existing_businesses_exempt` con el número de negocios que ya había, `simulation_still_on=false`.

Agrega precios por número de talleres, la prueba de 7 días, el bloqueo de trabajos nuevos al día 8 y las funciones que usan `mp-checkout` y `mp-webhook`. Los negocios que ya existían quedan exentos. Apaga el pago simulado. Pasos completos en [cobro con Mercado Pago](../docs/cobro-mercado-pago.md).

## Actualización: tope de espacio por negocio

Con SQL14 ya instalado, ejecuta completo **una sola vez** [37_tope_espacio_negocio.sql](37_tope_espacio_negocio.sql), como `postgres` en una consulta nueva. Resultado: `business_cap_ready=true`, `trigger_ready=true`, `data_changed=false`.

Pone un tope de 2 GB de fotos y videos por negocio. Lo que ya está subido se conserva; solo se rechazan cargas nuevas que pasen el tope, con el mensaje `MEDIA_STORAGE_LIMIT`. Los topes que ya existían siguen igual: foto de hasta 5 MB y 1600 px, video de hasta 20 MB y 30 s, 20 adjuntos por trabajo, solo JPEG y MP4 en un bucket privado.

## Actualización: resumen financiero del listado

Con SQL13 ya instalado, ejecuta completo **una sola vez** [36_resumen_financiero_listado.sql](36_resumen_financiero_listado.sql), como `postgres` en una consulta nueva. **No repitas SQL13 ni otros anteriores.** Resultado: `job_financial_batch_ready=true`, `payments_created=false`, `access_changed=false`.

Agrega una consulta protegida por lote para mostrar estado del pago y saldo de los trabajos de la página actual. No registra/anula pagos, modifica datos ni cambia accesos de personas; la función autenticada consulta las mismas tablas bajo sus políticas existentes. No sustituye el presupuesto ni genera cobros. Si informa que ya existe o falla, conserva el diagnóstico y no borres objetos para reinstalar. Después prueba el nuevo resumen en Trabajos → Actualizar trabajos. [Contrato](../docs/job-payments-contract.md#resumen-financiero-del-listado).

## Actualización: cierre y reapertura de locales

Con SQL27 y SQL34 ya instalados, ejecuta completo **una sola vez** [35_cierre_reapertura_locales.sql](35_cierre_reapertura_locales.sql), como `postgres` en una consulta nueva. **No repitas SQL34 ni otros anteriores.** Resultado: `location_closure_ready=true`, `location_reopening_ready=true`, `data_deleted=false`.

Agrega cierre reversible en **Mis locales**, libera cupos sin borrar expedientes y permite reabrir con plan vigente. Retira accesos e invitaciones al cerrar; reabre solo al propietario. Bloquea trabajos/reclamaciones pendientes y el cierre del local seleccionado. Verifica antes los cuerpos de las funciones que actualiza y conserva sus propietarios/permisos; si falla o ya existe, comparte el diagnóstico sin retirar controles ni borrar objetos. No cobra, crea usuarios Auth ni cierra locales durante la instalación. [Contrato](../docs/subscriptions-contract.md#cierre-y-reapertura-reversibles).

## Actualización: locales y cupos del equipo

Con SQL26 y SQL33 instalados, ejecuta completo una sola vez [34_locales_cupos.sql](34_locales_cupos.sql), como `postgres` en una consulta nueva. No repitas migraciones anteriores ni fragmentos. Resultado: `locations_ready=true`, `worker_capacity_ready=true`, `real_payments_enabled=false`.

Habilita **Mis locales**, creación/vinculación recuperable y validación de cupos al aceptar o reactivar trabajadores. Conserva negocios, datos y membresías existentes; no crea usuarios Auth ni cobra dinero. Al vencer impide expansión, no borra ni retira accesos actuales. Si informa que ya existe, no borres objetos para reinstalar. [Reglas y límites](../docs/subscriptions-contract.md#13-mis-locales-y-cupos-del-equipo).

## Actualización: suscripción con pago simulado

Ejecuta completo [33_suscripciones_simuladas.sql](33_suscripciones_simuladas.sql) una sola vez, como `postgres` en una consulta nueva, sobre la instalación existente. No repitas los SQL anteriores. Agrega empresa contratante/local, suscripción, precios provisionales y recibos privados; la vinculación ocurre solo al activar un plan por su propietario. **No cobra dinero ni asigna planes a cuentas existentes durante la instalación.**

Resultado: `subscription_checkout_ready=true`, `simulated_checkout_enabled=true`, `real_payments_enabled=false`. Después abre Inicio → Mi suscripción. El botón asigna Personal o Negocio con vigencia de 1, 3 o 12 meses y confirma un pago **simulado**. Enterprise requiere cotización; Gratuito no está disponible. Si ya existe o falla, no borres objetos ni retires controles para reinstalar.

**Gate de publicación:** esta instalación habilita deliberadamente simulación en el servidor para desarrollo. Antes de comercializar, el administrador debe deshabilitar `private.subscription_settings.simulation_enabled`; el propietario de la app no puede cambiar ese valor. No sustituir ese control por ocultar un botón. La pasarela, aprobación y cobros reales siguen pendientes. SQL34 integra cupos con invitaciones y agrupación explícita de locales; SQL35 agrega cierre reversible. [Contrato y límites](../docs/subscriptions-contract.md).

## Actualización: reportes y seguimiento privado

Con SQL30 ya instalado, ejecuta **completo una sola vez** [31_32_actualizacion_comercial.sql](31_32_actualizacion_comercial.sql), como `postgres` en consulta nueva. Reúne SQL31/32 en una transacción: reporte por periodo solo propietario y enlaces privados revocables de consulta sin cuenta. Resultado: `period_reports_ready=true`, `private_customer_tracking_ready=true`. No repetir SQL anteriores ni ejecutar además 31/32 individuales. No configura Auth, SMTP, proveedores, cobros ni publica el portal. Crear un enlace después requiere confirmación en el detalle; quien lo tenga podrá consultar sus datos públicos. Si ya existe o falla, comparte el diagnóstico sin borrar objetos ni quitar controles.

Fuentes individuales: [31_reportes_periodo.sql](31_reportes_periodo.sql), [32_seguimiento_privado_cliente.sql](32_seguimiento_privado_cliente.sql). Si ya ejecutaste el 31 individual, no uses el unificado: continúa únicamente con el 32 tras confirmar el resultado. PDF de trabajos no requiere SQL nuevo. [Documentos/reportes](../docs/customer-documents-contract.md), [enlaces/seguridad](../docs/customer-tracking-contract.md).

## Actualización: presupuestos, resumen y exportación

Ejecuta completo [30_presupuestos_resumen_exportacion.sql](30_presupuestos_resumen_exportacion.sql) **una sola vez después del 29**, como `postgres`, en una consulta nueva. No repitas los anteriores. Agrega presupuestos versionados, respuestas registradas por el propietario, servicios solicitados posteriores a recepción, resumen de saldos/reclamaciones/fechas y exportación privada. No crea usuarios, no cambia cargos existentes, no configura proveedores ni envía mensajes.

Resultado esperado: `job_estimates_ready=true`, `business_summary_ready=true`, `business_export_ready=true`. Si informa que ya existe o falla, comparte el diagnóstico sin borrar tablas ni quitar comprobaciones. [Contrato y límites](../docs/job-estimates-contract.md).

## Actualización: avisos y reemplazos

Ejecuta completo [29_avisos_reemplazos.sql](29_avisos_reemplazos.sql) **una sola vez después del 28**, como `postgres`, en una consulta nueva. No repitas los anteriores. Crea avisos/recordatorios internos y relaciones de piezas; no cambia contraseñas, precios, pagos, cobertura ni envía mensajes. Resultado esperado: `attention_inbox_ready=true`, `material_replacements_ready=true`. Si falla la transacción, comparte el error; no borres tablas ni intentes reinstalar a ciegas.

# SQL para ejecución manual en Supabase

## Intervención relacionada SQL28

Después de SQL27, ejecutar completo [28_intervencion_garantia.sql](28_intervencion_garantia.sql) en una consulta nueva como `postgres`, una sola vez. No repetir SQL anteriores. Agrega la creación atómica de un trabajo relacionado por reclamación y enlaces en ambos sentidos. Conserva el original y sus pagos; no aprueba cobertura ni configura Auth o mensajes. Resultado esperado: `claim_interventions_ready=true`. Si ya existe, detenerse sin borrar objetos. [Contrato](../docs/warranty-claims-contract.md#intervención-relacionada).

## Reclamaciones SQL27

Con seguimiento SQL11 instalado, ejecutar completo [27_reclamaciones_garantia.sql](27_reclamaciones_garantia.sql) en una consulta nueva como `postgres`, una sola vez. No repetir SQL00–26. Agrega recepción, revisión y resolución de reclamaciones con condiciones originales y auditoría privada. No cambia trabajos, pagos, catálogo, Auth ni envía mensajes. Resultado esperado: `warranty_claims_ready=true`.

Si informa que ya existe, detenerse y consultar el diagnóstico; no borrar tablas, roles o funciones. Una ejecución incompleta no se repara quitando la comprobación. [Contrato](../docs/warranty-claims-contract.md), [evidencia y pendientes](../docs/implementation-plan.md).

**Actualización de operación con SQL18 y fotos/videos SQL14 instalados:** copiar completo [19_24_operacion_unificada.sql](19_24_operacion_unificada.sql). Reúne clientes/vehículos, foto principal, ajustes, comunicación, aviso de terminación y equipo. Aplica solo módulos faltantes y verifica los existentes antes de continuar; no repetir SQL00–18.

La [auditoría de cierre local](../docs/implementation-plan.md#auditoría-de-cierre-local-de-los-cuatro-bloques) distingue los recorridos comprobados en PostgreSQL/navegador aislados de Supabase y Android todavía no verificados. Un resultado local no autoriza cambios ni acredita la instalación remota.

**Si ya tienes recepción y vehículos asociados funcionando:** usa [un solo SQL para las funciones nuevas](08_10_actualizacion_unificada.sql). Reúne08,09 y10 y aplica únicamente los módulos faltantes compatibles. No repitas la instalación inicial.

**Instalación sencilla, un solo archivo:** [00_base_unificada.sql](00_base_unificada.sql). Incluye la estructura de recepción y perfiles en una sola transacción, sin configurar RLS ni políticas. No necesitas MCP, instalar herramientas o proporcionar credenciales en el chat.

## Registro y giros SQL26

Con SQL24 y SQL25 instalados, ejecutar **solo** [26_registro_giros_reparacion.sql](26_registro_giros_reparacion.sql), completo en una consulta nueva como `postgres`. No sustituir valores, no repetir SQL00–25 y no seleccionar únicamente líneas.

Agrega registro autónomo del propietario, 27 giros, cambio de giro en Ajustes, tipo y serie de equipos. Conserva fichas, trabajos y permisos anteriores; no crea cuentas Auth, contraseñas, cobros ni datos de clientes al instalarse. La cuenta Auth se crea desde el registro de la app; después de confirmar correo se configura el negocio.

El resultado final devuelve `owner_setup_ready`, `repair_presets_ready` y `repair_assets_ready` en `true`. Si falla, detenerse y compartir el diagnóstico: la transacción revierte; no borrar objetos ni ampliar permisos. Si dice que ya existe, no reinstalar. [Contrato y recuperación](../docs/repair-business-contract.md).

## Opción sencilla: copiar y ejecutar una vez

1. Abrir el proyecto de **desarrollo de esta app** en Supabase → **SQL Editor**.
2. Abrir [00_base_unificada.sql](00_base_unificada.sql), copiar **todo** y pegarlo en una consulta nueva con rol administrativo `postgres`.
3. Pulsar **Run** una vez. No hay valores que sustituir. El diagnóstico final devuelve **nueve filas**, con `anon_any_access`, `authenticated_any_access` y `service_role_any_access` en `false`.

**Límite importante:** esta opción sirve para crear y administrar la estructura desde el panel. Revoca permisos de los roles de API en los objetos nuevos para no dejar las tablas abiertas mientras se pospone RLS. La app todavía no puede leer o escribir estas tablas. No dar permisos ni usar una clave de servicio en Expo para saltar ese bloqueo; antes de conectarla, aplicar una migración específica de seguridad y comprobar sesiones reales. RLS no requiere MCP: puede configurarse con SQL.

Si el proyecto configura RLS automáticamente mediante sus propios triggers, `row_security` puede aparecer en `true`: este archivo no los modifica ni desactiva protecciones existentes. Si hay políticas automáticas inesperadas, se detiene para revisar.

**No mezclar las opciones:** 00 es alternativa a 01 + 02, no un paso previo. Si ya se ejecutó 01 o 02, no usar 00; si se ejecuta 00, no ejecutar después 01/02. Ante «already exists», detenerse sin borrar nada: hace falta un archivo incremental para esa estructura existente. Un fallo anterior a `commit` revierte la instalación; consultar [recuperación](#si-aparece-un-error).

Incluye las **nueve tablas actuales**: negocios, membresías, perfiles, clientes, vehículos, trabajos, relación de vehículo, eventos y recibos privados. No agrega cuentas Auth, datos de negocio, servicios/materiales/pagos/garantías todavía no implementados ni RPC de escritura. El resto del alcance funcional se conserva; no se presenta este archivo como toda la aplicación.

**Alternativa con lectura protegida por RLS:** [01_base_acceso_recepcion.sql](01_base_acceso_recepcion.sql) y después [02_perfiles_acceso.sql](02_perfiles_acceso.sql), cada archivo completo. Los pasos siguientes corresponden **solo a esa alternativa**. No repetir 01 si ya está instalado.

**Alcance del archivo 01:** estructura y acceso de lectura del recorrido de recepción. No contiene login ni RPC de escritura; el inventario de implementación y ejecución está en el [plan técnico](../docs/implementation-plan.md). Este archivo no instala por sí solo toda la aplicación.

**Para visualizar la app y sus procesos:** [Guía visual con diagramas](PROCESOS.md). Este README conserva los pasos de ejecución y recuperación del SQL.

## Agregar servicios e insumos: SQL 08

Con 07 instalado, copiar **todo** [08_servicios_insumos.sql](08_servicios_insumos.sql) en una consulta nueva como `postgres` y ejecutar una vez. No guardar conceptos mientras se instala; no repetir 00–07 ni borrar borradores.

Resultado esperado: `authenticated_add_item=true`, `anon_add_item=false`, `direct_item_write=false`.

Recargar la app → abrir un trabajo → **Agregar servicio** o **Agregar insumo**. Registrar nombre y, si se conoce, precio; guardar y comprobar la línea y su importe. El propietario puede marcar «Guardar también en catálogo de servicios»; agregar otro servicio desde esa plantilla copia valores editables. Los insumos tienen cantidad/unidad, origen/estado y compra/garantía separados. Costo unitario interno y precio unitario al cliente no se mezclan. Precio vacío queda pendiente, cero es explícito; el total registrado no es saldo ni factura.

SQL08 añade dos tablas públicas y recibos privados con RLS, un rol limitado y RPC transaccional. No cambia Auth ni receive_job, no crea registros ficticios ni abre escrituras de tablas. Los eventos usan el tipo existente job_details_updated y distinguen action=item_added. Contrato y límites en [servicios/insumos](../docs/job-items-contract.md); pruebas manuales en [validación](../docs/database-validation.md#servicios-e-insumos).

Ante error: conservar captura, seguir recuperación, reportar el mensaje exacto. No forzar grants ni reinstalar. La aplicación local y la prueba PostgreSQL desechable no acreditan instalación remota ni Android.

## Asociar vehículos al cliente: SQL 07

Con 06 instalado, copiar **todo** [07_vehiculos_por_cliente.sql](07_vehiculos_por_cliente.sql) en una consulta nueva como `postgres` y ejecutar una vez. No guardar recepciones mientras se aplica; conservar borradores. No repetir los archivos anteriores.

Resultado esperado: `customer_vehicle_relationship_ready=true`, `authenticated_vehicle_options=true`, `direct_vehicle_write=false` y `unassigned_vehicles` con el número de fichas antiguas pendientes de asociación. Solo se asignan automáticamente las de un único cliente en su historial; varios clientes/sin historial no se adivinan y requieren revisión administrativa explícita.

Después recargar la app: Nuevo trabajo → cliente Guardado → elegir cliente. Se selecciona su último vehículo utilizado o, sin antecedentes, el primero registrado; puede elegirse otro o Nuevo. Los vehículos nuevos se asocian al guardar. Si no hay vehículos asociados, se abre la captura de uno nuevo. Backend rechaza carros de otro cliente aunque pertenezcan al mismo taller. Los detalles y recibos anteriores conservan sus IDs y cliente original.

07 comprueba la RPC conocida después de 06, añade columna/FK/índice y vista invoker de consulta; mantiene RLS, permisos mínimos y firma de recepción. No modifica usuarios Auth ni abre escrituras directas. Ante error, seguir recuperación y no forzar grants ni borrar funciones.

## Corregir identidad de recepción después de 05

Aplicar [06_reparar_identidad_recepcion.sql](06_reparar_identidad_recepcion.sql) después de 05, antes de verificar recepción por API. En Supabase administrado, `postgres` puede utilizar `auth` sin poder delegar su USAGE a un rol propio. El GRANT de 05 puede producir una advertencia y no concederlo; sus indicadores finales no comprueban ese acceso.

1. Con 05 instalado, copiar **todo 06** en una consulta nueva como `postgres` y ejecutar una vez. No repetir 00/04/05 ni borrar funciones o roles.
2. Resultado esperado: `reception_identity_repaired=true`, `authenticated_receive=true`, `anon_receive=false`, `direct_job_write=false`.
3. Recargar la app y **reintentar la intención pendiente**, conservando payload y clave. No descartar el borrador para empezar otra recepción.

06 no modifica el esquema administrado `auth`, usuarios ni credenciales. Ajusta la identidad en la RPC y las dieciséis policies del receptor, utilizando el helper invoker privado descrito en el [contrato](../docs/first-slice-contract.md#6-grants-y-políticas-del-corte). Conserva propietario, firma, grants API, tablas, recibos y claves. Valida el cuerpo original de 05 antes de reemplazarlo; ante cambios inesperados o falta de permisos de administración del rol, se detiene y revierte. No ampliar grants ni usar SUPERUSER para forzarlo. Una segunda ejecución también se detiene sin reemplazar objetos.

## Habilitar consulta desde la app después de 00

El archivo [04_lectura_protegida.sql](04_lectura_protegida.sql) es **incremental sobre 00**, no reinstala tablas ni modifica registros. Añade protección por filas y concede únicamente SELECT a cuentas autenticadas: perfil propio, membresías propias activas y datos de sus talleres. No da escrituras, roles nuevos ni acceso a recibos privados.

1. Confirmar que este proyecto tiene 00 instalado y conservar recuperación de sus datos. No ejecutar 01/02 encima.
2. Leer y copiar **todo 04** en una consulta nueva del SQL Editor con rol administrativo `postgres`, en el mismo proyecto de desarrollo.
3. Ejecutar una vez. Resultado esperado: **ocho filas públicas**, `row_security` y `authenticated_select` en `true`; `authenticated_write` y `anon_select` en `false`.
4. Recargar la app y actualizar accesos. Con perfil y una membresía activa, entra directamente al listado; con varios talleres, solicita selección. Sin trabajos, muestra lista vacía, no fixtures.

**Importante:** antes se pospuso RLS dejando cerrada la API. Este archivo es el paso de protección necesario para habilitar lectura; no existe una variante de conexión con tablas abiertas. Su preparación local no significa que se haya ejecutado. Si aún no se desea aplicar protección, mantener las tablas cerradas y la app mostrará el acceso pendiente.

El preflight exige tablas existentes sin políticas ni grants API anteriores. Si ya se aplicó 04 o existe otra configuración de seguridad, se detiene sin sustituirla. Ante un error, no borrar políticas ni repetir instaladores: revisar la causa. No aplicar este archivo sobre la alternativa 01/02.

El diagnóstico de permisos no prueba aislamiento: comprobar con sesiones reales que otra cuenta/no miembro/inactivo no lee estos datos, que `anon` no accede y que INSERT/UPDATE/DELETE directos siguen denegados. La validación del SQL y evidencia viven en el plan técnico.

## Habilitar Nuevo trabajo: 05 y reparación 06

**Con 00 y 04 instalados:** copiar y ejecutar completo [05_recepcion_transaccional.sql](05_recepcion_transaccional.sql) una vez, en una consulta nueva con rol `postgres` del mismo proyecto. No sustituir valores ni ejecutar 00/01/02 otra vez.

Resultado esperado: una fila, `authenticated_receive = true`, `anon_receive = false`, `direct_job_write = false`.

Después de 05, aplicar [06](06_reparar_identidad_recepcion.sql) conforme a la sección de reparación de identidad. Luego recargar la app → **Nuevo trabajo** → cliente nuevo/guardado → vehículo nuevo/guardado → motivo → **Guardar recepción**. Abre el detalle del trabajo confirmado; al volver se actualiza el listado. No crea pagos, servicios, fotos ni mensajes.

Este incremental instala `receive_job`, validadores privados y un rol interno **sin login ni bypass de RLS**. Solo ese rol puede insertar los registros del recorrido y finalizar su recibo; la app sigue sin escritura directa. No toca usuarios Auth, contraseñas, datos existentes ni políticas anteriores. La reserva, cliente/vehículo nuevos, trabajo, vínculo y evento se confirman juntos. Un reintento autorizado con la misma clave y datos devuelve los IDs originales.

- Si falta 04 o ya existen los objetos de recepción, se detiene sin sustituirlos. No eliminar roles/policies para forzarlo.
- Si una copia anterior de 05 falló con `permission denied for function receive_job`, usar el archivo actualizado completo: concede EXECUTE antes de transferir el propietario y retirar la membresía temporal. Si se ejecutó el archivo entero, ese fallo fue anterior a `commit`; no reinstalar 00/04 ni abrir tablas. En una sesión abortada, ejecutar `rollback;` y después 05 completo. Si informa objetos existentes, detenerse: puede haberse ejecutado una selección o confirmado otra versión, y debe inspeccionarse el catálogo sin borrar nada.
- Ante error antes del `commit`, seguir [recuperación](#si-aparece-un-error); no ejecutar partes sueltas.
- Ante fallo de red en la app, mantener la captura y usar **Reintentar la misma recepción**: no asumir que la BD no guardó.
- Los permisos del diagnóstico no acreditan la API ni concurrencia. El checklist de verificación está en [recepción conectada](../docs/database-validation.md#recepción-conectada).

## Antes de pulsar Run

- [ ] Confirmar en el panel que es el proyecto de desarrollo de esta app, no el de otro sistema ni producción.
- [ ] Si ya hay tablas o datos propios, conservar una copia/restauración comprobable antes de cualquier cambio. Este instalador no adapta una base existente.
- [ ] Usar SQL Editor con el rol administrativo `postgres`; no ejecutarlo desde Expo ni con credenciales de usuarios finales.
- [ ] Leer los límites del recorrido. Autenticación y lectura del taller tienen requisitos distintos; seguir la guía de conexión.

## 1. Instalar la base de recepción: archivo 01

1. Abrir tu proyecto en Supabase → **SQL Editor** → una consulta nueva.
2. Abrir el archivo SQL en tu PC y copiar **todo**, desde `begin;` hasta la consulta final. No ejecutar solo una selección ni copiar los cercos Markdown de esta guía.
3. Pulsar **Run** una vez. No requiere sustituir correos, UUID, contraseñas o zona horaria.
4. El resultado final debe tener **ocho filas**:
   - `row_security`: `true` en todas.
   - `authenticated_select`: `true` en las siete tablas `public`; `false` en `private.operation_receipts`.
   - `anon_any_access` y `authenticated_write`: `false` en todas.
5. En Table Editor comprobar las siete tablas de `public`; elegir schema `private` para ver la octava como administrador. Que estén vacías es esperado.
6. No reejecutar para «actualizar». Guardar el resultado sin credenciales ni datos personales y continuar con el archivo 02.

## 2. Instalar los perfiles: archivo 02

1. Confirmar que 01 está instalado y que no existe `public.profiles`. Si ya existe, revisar su estructura antes de continuar; no borrarlo para forzar la instalación.
2. Copiar y ejecutar **todo** [02_perfiles_acceso.sql](02_perfiles_acceso.sql), desde `begin;` hasta su consulta final, en una consulta nueva del mismo proyecto y con el rol administrativo.
3. El diagnóstico debe devolver **una fila**, `public.profiles`, con `row_security` y `authenticated_select` en `true`; `anon_any_access` y `authenticated_write` en `false`.
4. Comprobar la nueva tabla vacía en Table Editor. El archivo no genera usuarios, perfiles, negocios ni membresías, y no modifica Auth o las tablas del archivo 01.

El contrato de columnas/permisos está en [Perfil de usuario](../docs/access-and-onboarding.md#8-perfil-de-usuario-contrato-físico-inicial). Este archivo no añade login a Expo: prepara una lectura propia para el futuro adaptador real. No repetirlo si ya fue aplicado.

## Alta administrativa inicial

### Cuenta de prueba

Solo en el proyecto de desarrollo, sin información real:

1. En **Authentication → Users**, crear y confirmar la cuenta con correo `propietario.prueba@example.com`. Elegir su contraseña en Auth; nunca insertarla en tablas SQL. Este correo ficticio no recibe mensajes: utilizar la confirmación administrativa de esa cuenta, sin desactivar globalmente la confirmación de correos.
2. Copiar y ejecutar **todo** [03_cuenta_prueba.sql](03_cuenta_prueba.sql) en SQL Editor. No hay UUID ni datos que sustituir: localiza la identidad por el correo anterior y registra perfil, taller y membresía de propietario.
3. El resultado final debe contener una fila: `Propietario de prueba`, `propietario_prueba`, `Taller de prueba`, rol `owner` y estado activo. No acredita inicio de sesión real ni habilita acceso API.

Si falta la cuenta o está sin confirmar, se detiene antes de crear registros. Repetir el archivo conserva exactamente los mismos registros; si algún antecedente es diferente, se detiene sin sobrescribirlo ni cambiar roles. No reutilizar esta cuenta o contraseña de prueba en producción. El archivo no crea/cambia usuarios Auth, passwords, políticas o permisos.

### Cuenta personal y taller

Después de instalar la estructura mediante 00 **o** mediante 01 + 02:

1. Crear la cuenta personal desde la administración de **Supabase Auth**, eligiendo allí correo y contraseña. Obtener su UUID; no insertar contraseñas o usuarios arbitrarios en `auth.users`.
2. En SQL Editor, usar un INSERT administrativo para `profiles`: `id` = UUID de Auth, `name` = nombre de la persona y `username` opcional conforme al contrato. Las fechas tienen valor inicial del servidor.
3. Registrar `businesses` con nombre y zona horaria válida. Para un taller existente, conservar su UUID y no duplicarlo.
4. Registrar `business_members` con UUID del taller y de Auth, `role = 'owner'` para propietario o `'operator'` para trabajador, y `is_active = true`. Una sola membresía por persona/taller.
5. Verificar perfiles y accesos con sesiones reales conforme a [verificación de BD](../docs/database-validation.md). Con la opción 00, hacerlo únicamente después de su migración de seguridad; por ahora solo hay administración desde el panel. Los INSERT administrativos no prueban RLS.

Cada trabajador recibe su propia cuenta; el propietario de la app no necesita acceso administrativo al proyecto Supabase. Esta provisión es la vía inicial, no una pantalla implementada para crear trabajadores. No hay planes, cupos, expiración de licencia ni invitaciones automáticas en este acceso. No compartir contraseñas, correos personales o UUID reales en documentación/evidencia pública.

## Qué incluyen los archivos y qué no

| Incluye ahora | No incluye todavía |
| --- | --- |
| Negocios/membresías, clientes, vehículos, trabajos, vínculo de vehículo, eventos y recibos privados (01); perfil personal con nombre y usuario opcional (02) | Registro autónomo del propietario, edición del perfil desde app, foto personal, invitaciones, empresas/sucursales, planes o suscripciones |
| Tipos, límites de texto, FKs del mismo negocio, unicidad e índices | Servicios, materiales/tiendas, pagos, garantías, fotos, WhatsApp o IA |
| RLS y SELECT limitado a membresías propias activas mediante 04; RPC de recepción mediante 05 + 06; acceso API cerrado en 00 | RPC `update_job_details`, transiciones o trigger general de auditoría; recepción se habilita mediante 05 + 06 |
| Transacción y comprobaciones de permisos antes de commit | Usuarios Auth, negocios, membresías o registros iniciales |

Sin cuentas y membresías provisionadas, un usuario de la app no puede leer ningún taller. Puede consultar su propio perfil sin membresía, pero eso no concede acceso operativo. Las cuentas se gestionan mediante Supabase Auth; perfiles y dominio se preparan mediante INSERT administrativos conforme a [verificación de BD](../docs/database-validation.md). Crear el esquema no configura login ni conecta Expo. Servicios, insumos, pagos y garantías conservan su alcance funcional; su implementación se realiza por recorridos.

Las restricciones de tabla no sustituyen las operaciones transaccionales: una recepción todavía debe crear trabajo, vehículo relacionado, evento y recibo juntos; la auditoría/versiones y los payloads JSON requieren las RPC del siguiente corte. No conceder INSERT/UPDATE para «hacer funcionar» el formulario.

`private` no debe incorporarse a los schemas expuestos de Data API. El script no cambia la lista de schemas expuestos, Auth, Storage, extensiones, Realtime ni configuración global. Consultar el ajuste en el panel antes de la integración real. Las consultas ejecutadas en SQL Editor como administrador **no prueban** aislamiento entre usuarios: faltan pruebas reales con sesiones A/B, inactiva y anónima.

## Si aparece un error

- **«already exists» / schema `private` / tabla `profiles`:** el instalador se detiene sin reemplazar objetos. No borrar tablas/schema ni quitar la comprobación. Hace falta revisar solo la estructura existente y preparar una adaptación específica; no enviar filas de clientes.
- **Permisos o requisitos Auth:** confirmar proyecto Supabase y rol del SQL Editor. No dar permisos públicos ni desactivar RLS para resolverlo.
- **Cualquier error antes de `commit;`:** las sentencias de instalación están en una transacción; no deben quedar instaladas parcialmente. Si la sesión informa una transacción abortada, ejecutar `rollback;` para cerrarla. Conservar el mensaje y revisar antes de intentar otra vez.
- **Error solo en la consulta posterior a `commit;`:** la instalación puede haberse confirmado. No repetir el instalador; verificar las tablas y resolver la consulta de diagnóstico.
- **Instalación ya aplicada:** una segunda ejecución falla deliberadamente; no es un upgrade ni una migración idempotente. No hay script de borrado/reset o rollback destructivo de una instalación confirmada.

## Siguiente archivo, cuando se delimite el corte

La instalación del recorrido completo requiere RPC de recepción/edición, provisión de cuentas/negocio, adaptador Supabase y verificaciones sobre registros persistidos. Los scripts posteriores son incrementales; no volver a pegar este instalador ni inventar datos comerciales. Organización/sucursal y requisitos comerciales se describen en [Acceso y cuentas](../docs/access-and-onboarding.md).

**Historial y privacidad:** no hay secretos en estos archivos. Ejecutar manualmente evita dar acceso administrativo a esta sesión de Codex; no promete ausencia de historial en Codex o Supabase.

## Comprobación estática para programación

El usuario no necesita instalar herramientas para ejecutar el SQL en su panel. Para revisar cambios, [tests/check_structure.py](tests/check_structure.py), [tests/check_profiles.py](tests/check_profiles.py), [tests/check_unified.py](tests/check_unified.py) y [tests/check_provision.py](tests/check_provision.py) utilizan Python y `pglast==7.20`; no conectan ni ejecutan SQL en un motor. En un entorno virtual de herramientas, separado de la app:

```powershell
python -m pip install pglast==7.20
python C:\desarrollo\automatizacion\sql\tests\check_structure.py
python C:\desarrollo\automatizacion\sql\tests\check_profiles.py
python C:\desarrollo\automatizacion\sql\tests\check_unified.py
python C:\desarrollo\automatizacion\sql\tests\check_provision.py
```

Comprueba sintaxis SQL/PL/pgSQL y estructura declarada. No resuelve funciones contra el catálogo real ni prueba RLS, transacciones o comportamiento de API. La evidencia de ejecución estática y las pruebas de backend pendientes viven en el plan.

Referencias consultadas: [Supabase: RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [grants y Data API](https://supabase.com/docs/guides/api/securing-your-api), [Postgres: constraints](https://www.postgresql.org/docs/current/ddl-constraints.html). Evidencia y pendientes en el [plan](../docs/implementation-plan.md).

## Servicios solicitados al recibir (SQL 09)

1. Requiere08 instalado sobre la recepción con relación cliente/vehículo de07. Si08 no se ha aplicado, ejecutar primero [08_servicios_insumos.sql](08_servicios_insumos.sql) completo. No reinstalar00–08.
2. Copiar **todo** [09_servicios_en_recepcion.sql](09_servicios_en_recepcion.sql) a consulta nueva en el proyecto de desarrollo y ejecutar como `postgres` una vez.
3. Esperar `requested_services_ready=true`, `authenticated_receive=true`, `direct_item_write=false`.
4. Recargar app; Nuevo trabajo → Servicios solicitados → agregar libre o catálogo → Guardar trabajo. Confirmar dos grupos en detalle: solicitados y realizados. Sin servicios también funciona.

09 comprueba cuerpos/owners esperados antes de modificar RPC existentes; preserva clientes, visitas y recibos, y rellena únicamente el estado realizado de líneas previas. Si rechaza instalación por RPC inesperada o columna existente, detenerse y revisar el diagnóstico; no borrar datos ni saltarse el control. No concede escritura directa ni cambia Auth administrado.

## Editar y marcar servicios realizados (SQL 10)

1. Requiere08 y09 instalados. No repetir archivos anteriores.
2. Copiar **todo** [10_editar_realizar_servicios.sql](10_editar_realizar_servicios.sql) a una consulta nueva en el proyecto de desarrollo y ejecutar una vez como `postgres`.
3. Resultado: authenticated_edit_service=true, anon_edit_service=false, direct_item_update=false.
4. Recargar app → abrir trabajo → Editar servicio registrado → elegir servicio. Guardar cambios o Guardar y marcar realizado; esta última acción pide confirmación.
5. Comprobar mismo servicio/ID, importes actualizados e historial. No agregar otra línea para marcarlo realizado. La garantía de mano de obra sigue pendiente de entrega.

Si falla instalación, conservar diagnóstico y no borrar tablas/recibos. Si edición requiere10 y hay petición pendiente, aplicarlo completo y reintentar sin descartar la captura.

## Actualización unificada 08–10

**Archivo único:** [08_10_actualizacion_unificada.sql](08_10_actualizacion_unificada.sql).

1. Abrir el proyecto de desarrollo de esta app → SQL Editor; rol `postgres`.
2. Copiar **todo el archivo** y ejecutar como una consulta. No sustituir valores ni copiar SQL08/09/10 adicionalmente.
3. Resultado esperado:

| Resultado | Valor |
| --- | --- |
| services_and_materials_ready | true |
| reception_services_ready | true |
| service_edit_ready | true |
| anonymous_edit | false |
| direct_item_update | false |

4. Recargar app; probar recibir con servicios, agregar insumos y editar/marcar realizado.

Requiere recepción protegida y vehículos por cliente (00/04/05/06/07). Reconoce instalaciones completas de08,09,10 mediante RPC/owners/contratos conocidos y comprobaciones de seguridad; instala solo lo faltante. Estado parcial o RPC desconocida: detenerse con el diagnóstico, sin borrar ni forzar permisos. Incluso si todo está instalado, comprueba el contrato y no reescribe los módulos. Una falla revierte **toda** esta actualización.

Archivo derivado de los tres instaladores canónicos, cuyos cuerpos se conservan exactamente sin BEGIN/COMMIT/diagnósticos internos. Las pruebas comprueban hashes de las fuentes y compatibilidad de instalación. Si cambia un instalador, regenerar y revalidar el paquete; no modificar el bloque copiado por separado.

## Seguimiento: estado y fecha estimada (SQL11)

Después de tener SQL10 instalado, abrir [11_seguimiento_trabajos.sql](11_seguimiento_trabajos.sql), copiar el archivo completo y ejecutar una vez como `postgres` en SQL Editor. No necesita volver a ejecutar SQL00–10 ni crea usuarios. Si faltan08–10, seguir primero la actualización unificada indicada arriba. Una instalación existente/parcial de11 se rechaza sin cambios: no reinstalar ni borrar objetos para forzarla.

Resultado esperado:

| authenticated_followup | anon_followup | direct_job_update |
|---|---|---|
| true | false | false |

Luego recargar la app, abrir un trabajo y usar **Seguimiento**:

1. Agregar una fecha estimada manual, guardarla y verificarla en la tarjeta y el historial.
2. Cambiar de Recibido a En proceso. Detener/cancelar/reabrir solicita motivo.
3. Terminar no entrega ni registra pagos. Desde Terminado, Entregado pide fecha efectiva y confirmación.
4. Ante respuesta incierta, conservar captura y usar Reintentar; no crear otra intención. Ante versión distinta, revisar datos actuales antes de reemplazar el borrador.

SQL11 no aplica fechas inventadas a trabajos entregados anteriormente: sin fecha efectiva, se muestran pendientes de regularización. No se habilita corrección de entrega pasada, pagos, envío de mensajes, vencimientos ni avisos automáticos.

Prueba local desechable: `node sql/tests/check_followup_runtime.mjs`. Usa el runtime ya registrado del proyecto, no Supabase remoto. Contrato y limitaciones: [seguimiento](../docs/job-followup-contract.md); evidencia actual en [plan](../docs/implementation-plan.md).

## Inicio operativo (SQL12)

1. Con SQL11 instalado, abrir [12_inicio_taller.sql](12_inicio_taller.sql) y copiar **todo el archivo** a una consulta nueva en SQL Editor.
2. Ejecutar una vez como `postgres`. No repetir SQL00–11 ni cambiar permisos de Auth.
3. Esperar:

| authenticated_home | anon_home | security_definer |
|---|---|---|
| true | false | false |

4. Recargar app → Inicio. Comprobar contadores; pulsar uno abre los trabajos de ese estado. Nuevo trabajo abre recepción; Ver todos incluye entregados/cancelados.
5. Abrir un trabajo, modificar estado/fecha y volver: Inicio vuelve a consultar. Un trabajo detenido y vencido tiene una tarjeta con ambas etiquetas.

SQL12 solo añade consulta e índice. No altera trabajos, eventos, recibos o membresías. Instalación repetida se rechaza; conservar diagnóstico sin borrar objetos. Si cambia el día mientras se navegan páginas, Actualizar/Reintentar reinicia desde la primera página. Sin conexión, valores conservados se identifican como última consulta, no datos vigentes.

Validación PostgreSQL local desechable: `node sql/tests/check_home_runtime.mjs`. Contrato: [seguimiento e Inicio](../docs/job-followup-contract.md#consulta-de-inicio); evidencia y validación móvil pendiente: [plan](../docs/implementation-plan.md).

## Pagos y anticipos (SQL13)

1. Con SQL12 instalado, abrir [13_pagos_anticipos.sql](13_pagos_anticipos.sql), copiar **todo** y ejecutar una vez como `postgres` en SQL Editor.
2. No repetir instaladores anteriores, crear usuarios ni cambiar permisos Auth. Una instalación existente/parcial se rechaza: conservar diagnóstico, no borrar objetos.
3. Resultado esperado:

| authenticated_payment | anon_payment | direct_payment_write |
|---|---|---|
| true | false | false |

4. Recargar → abrir trabajo → Pagos y anticipos → Registrar pago. Capturar importe/fecha, método opcional, nota opcional y confirmar dinero recibido.
5. Consultar historial y pagado neto. Con conceptos completos, comprobar saldo/chip; sin conceptos o con precios vacíos, saldo sin determinar. Anticipo permitido sin tener todos los precios.
6. Como propietario, Anular registro → motivo → confirmación: original conservado y una corrección nueva. **No representa devolución de dinero**; corregir importe/método requiere anular y registrar el movimiento correcto.
7. Si falla la red, conservar intención y Reintentar guardado; no generar otra captura. Entregar/cancelar no crea movimientos automáticamente.

Métodos del piloto: efectivo, transferencia, tarjeta, otro o sin indicar. Son registros manuales, no una integración bancaria. Pagos disponibles en el detalle; no se añaden chips ficticios al listado/Inicio ni se mezclan con el estado operativo.

Prueba local desechable: `node sql/tests/check_payments_runtime.mjs`. Contrato: [pagos](../docs/job-payments-contract.md). Verificación remota/Android pendiente: [plan](../docs/implementation-plan.md).

## Fotos y videos privados (SQL14)

1. Con SQL13 instalado, copiar **todo** [14_fotos_videos.sql](14_fotos_videos.sql) a una consulta nueva y ejecutar una vez como `postgres`.
2. No crear el bucket manualmente, repetir instaladores anteriores ni modificar Auth. Instalación existente/parcial: detenerse y conservar el diagnóstico, sin borrar objetos.
3. Resultado esperado:

| Columna | Valor |
| --- | --- |
| private_media_bucket | true |
| upload_limit_ready | true |
| authenticated_media_complete | true |
| anon_media_read | false |

4. Recargar → trabajo → Fotos y videos → Agregar foto → revisar → Guardar en el trabajo → Ver foto. Web acepta videos MP4 ya reducidos; la compresión de video se prueba en un binario nativo propio, no Expo Go.

Preparación local: `node sql/tests/check_media_runtime.mjs` verifica catálogo/RLS/trigger contra PostgreSQL desechable con tablas Storage sintéticas; **no** prueba el servicio de archivos real. No insertar, actualizar o borrar objetos reales de `storage.objects` con SQL. [Contrato](../docs/job-media-contract.md) y [estado](../docs/implementation-plan.md#fotos-y-videos--2026-10-06).

## SQL15 — Cambiar un servicio registrado por uno del catálogo

1. Con SQL10 instalado, ejecutar completo [15_cambiar_servicio_catalogo.sql](15_cambiar_servicio_catalogo.sql) como `postgres`. No repetir SQL00–14.
2. Comprobar `authenticated_edit_service=true`, `editor_catalog_link=true`, `anon_edit_service=false`, `direct_item_update=false`.
3. Recargar la app → detalle → Editar servicio registrado → Cambiar por uno del catálogo. Confirmar la copia, revisar y Guardar cambios.
4. Comprobar el mismo servicio, nota y estado, con el nombre/precio/garantía nuevos. La plantilla no se modifica. «Dejar como personalizado» permite desvincular sin borrar valores.

El archivo no crea datos ni borra recibos; conserva reintentos SQL10 anteriores. Reinstalación se rechaza sin cambios. Contrato y recuperación: [servicios](../docs/job-items-contract.md#cambio-de-catálogo--compatibilidad-sql15).

## SQL16 — Editar insumos registrados

1. Con SQL10 instalado, copiar **todo** [16_editar_insumos.sql](16_editar_insumos.sql) en una consulta nueva y ejecutar una vez como `postgres`. No repetir SQL00–15.
2. Resultado esperado: `authenticated_edit_material=true`, `anon_edit_material=false`, `direct_item_update=false`. Si informa instalación existente/parcial, conservar el diagnóstico; no borrar objetos.
3. Recargar → detalle del trabajo → **Editar insumo registrado** → elegir insumo. Cambiar cantidad, precio, origen o estado; compra y garantía se despliegan cuando hagan falta.
4. Guardar y comprobar una sola línea actualizada, importe actual e historial. El costo interno no se suma al cliente y los pagos anteriores no cambian.
5. Ante respuesta incierta, usar **Reintentar edición de insumo** con la misma captura. Ante conflicto, consultar los datos actuales antes de volver a guardar.

Un solo archivo incremental, sin datos nuevos ni cambios en Auth. No implementa inventario ni elimina insumos. [Contrato](../docs/job-items-contract.md#editar-un-insumo-registrado). Prueba PostgreSQL local desechable: `node sql/tests/check_material_edit_runtime.mjs`; Supabase y Android se verifican por separado.

## SQL17 — Catálogo de servicios

1. Con SQL08 instalado, ejecutar una vez completo [17_catalogo_servicios.sql](17_catalogo_servicios.sql) como `postgres`. No repetir SQL00–16.
2. Resultado esperado: `authenticated_catalog_write=true`, `anon_catalog_write=false`, `direct_catalog_write=false`. Instalación previa/parcial: detenerse y conservar diagnóstico, sin borrar objetos.
3. Recargar app → Inicio → **Catálogo de servicios**. Crear servicio, editar precio/garantía y comprobar que una línea de trabajo anterior conserva su copia.
4. Archivar con confirmación: sale de Activos y de nuevas selecciones, aparece en Archivados. Reactivar lo vuelve a ofrecer. Operador consulta; solo propietario administra.
5. Si se interrumpe el guardado, **Reintentar operación del catálogo** conserva la intención original, también después de volver a entrar.

SQL17 agrega columnas, operación protegida, recibos/auditoría privados y validación de referencias activas; no reemplaza RPC anteriores ni elimina datos. Límite500 incluye archivados. [Contrato](../docs/job-items-contract.md#administración-del-catálogo-de-servicios). Pruebas locales: `node sql/tests/check_catalog_maintenance_runtime.mjs`.

## SQL18 — Tiendas y refacciones reutilizables

1. Con SQL17 instalado, ejecutar **todo** [18_catalogos_tiendas_refacciones.sql](18_catalogos_tiendas_refacciones.sql) una vez, como `postgres`. No repetir SQL00–17. No requiere crear usuarios ni cambiar Auth.
2. Resultado esperado: `authenticated_catalog_write=true`, `anon_catalog_write=false`, `direct_catalog_write=false`. Instalación previa/parcial: conservar diagnóstico, no borrar objetos.
3. Recargar la app → Inicio → **Tiendas**: crear ficha. **Refacciones**: crear pieza con unidad y, si corresponde, tienda, costo/precio y garantía predeterminados.
4. Detalle → **Agregar insumo** → **Elegir refacción del catálogo** → confirmar copia → ajustar datos de esta compra → Guardar concepto. Compra y detalles permite elegir otra tienda o escribirla.
5. Editar/archivar/reactivar catálogo conserva trabajos anteriores. Guardado incierto ofrece reintento con los mismos datos y borrador recuperable, no otra alta.

Un único SQL incremental: dos tipos de ficha, permisos protegidos, versionado, recibos e historial. Sin datos insertados, stock ni escritura directa de tablas desde la app. [Contrato](../docs/job-items-contract.md#catálogos-de-tiendas-y-refacciones). Pruebas locales: `node sql/tests/check_supply_catalog_runtime.mjs`.

## SQL19 — Edición de fichas de clientes y vehículos

Con SQL18 instalado, ejecutar todo [19_fichas_clientes_vehiculos.sql](19_fichas_clientes_vehiculos.sql) una vez como `postgres`. No repetir SQL anteriores. Esperado: `authenticated_record_edit=true`, `anon_record_edit=false`, `direct_record_write=false`.

Permite editar datos descriptivos desde Clientes y vehículos, con versión, reintento idempotente y auditoría privada. No cambia relaciones de trabajos ni cliente asignado al auto; no inserta registros o cuentas. Consulta e historial usan lecturas protegidas existentes. Prueba local desechable: `node sql/tests/check_customer_records_runtime.mjs`.

## SQL20 — Foto principal privada de vehículos

Con SQL19 y SQL14 instalados, ejecutar completo [20_foto_principal_vehiculo.sql](20_foto_principal_vehiculo.sql) una vez como `postgres`. Esperado: `authenticated_cover_write=true`, `anon_cover_write=false`, `direct_cover_write=false`. Sin seeds, nuevos buckets, objetos subidos por SQL o permisos de Auth.

Selecciona una foto lista de los trabajos del auto, con versión, reintento y auditoría privados; permite quitar selección sin borrar adjuntos. Datos descriptivos y versiones de trabajos no se modifican. Prueba local: `node sql/tests/check_vehicle_cover_runtime.mjs` (Storage modelado, no objetos reales).

## SQL21 — Ajustes compartidos del taller

`21_ajustes_taller.sql` se ejecuta completo una sola vez como postgres, después de SQL19. Agrega configuración privada, lectura para miembros activos y edición del propietario mediante RPC, con versiones/recibos/auditoría. No cambia Auth, nombre/zona del negocio, catálogos ni trabajos previos. No reejecutar si ya instalado; no copiar fragmentos sueltos. Validación local: `node sql/tests/check_business_settings_runtime.mjs`, PostgreSQL desechable; no sustituye prueba de tu Supabase. El SQL remoto sigue a cargo del usuario; consolidado incremental se prepara al cierre funcional.

## SQL22 — Historial compartido de comunicaciones

[22_historial_comunicaciones.sql](22_historial_comunicaciones.sql), completo una sola vez como postgres, requiere SQL21 y SQL14. Agrega preparaciones inmutables, resultados observables de la app y lectura paginada del historial protegido. No envía mensajes, cambia Auth/Storage o actualiza trabajos. Nunca declara envío/entrega/lectura por abrir WhatsApp. Sin seeds o nuevos usuarios. Prueba local desechable: `node sql/tests/check_message_history_runtime.mjs`. Integración UI y aplicación remota se registran separadamente en el plan; no repetir SQL anteriores.
## SQL25 — Diagnóstico y búsqueda de trabajos

Ejecutar completo [25_diagnostico_busqueda.sql](25_diagnostico_busqueda.sql) una vez como `postgres`, con SQL11 ya instalado. No repetir SQL anteriores. Resultado esperado: `job_details_ready=true`, `job_search_ready=true`, `direct_job_update=false`.

Agrega edición transaccional del diagnóstico con historial, versión e intención idempotente y búsqueda por cliente, vehículo/placa con estado y páginas. No inserta datos, modifica Auth/Storage, cambia relaciones o abre escrituras directas. Instalación previa/parcial: conservar diagnóstico y no borrar objetos. [Contrato del recorrido](../docs/first-slice-contract.md#4-contrato-update_job_details). Prueba desechable local: `node sql/tests/check_details_search_runtime.mjs`; instalación remota y recorrido web se acreditan aparte.

# SQL23 — Aviso de terminación

Ejecutar completo [23_aviso_terminacion.sql](23_aviso_terminacion.sql) **una sola vez**, como `postgres`, después de SQL22. No repetir archivos anteriores ni ejecutar fragmentos. Agrega sugerencias privadas desde eventos y reconocimiento idempotente. No envía mensajes, inserta cuentas o modifica Auth/Storage. Las terminaciones anteriores se recuperan al consultar, con datos actuales explícitamente identificados; no hay backfill automático durante instalación.

Prueba local: `node sql/tests/check_completion_notice_runtime.mjs`. Cubre evento sin UI, no duplicación, snapshot, reapertura, recuperación tras fallo, reconocimiento/reintento, permisos, revocación y aislamiento. PostgreSQL desechable no acredita instalación en Supabase. Integración de pantalla y SQL remoto se registran por separado en el plan.

# SQL24 — Equipo e invitaciones

Instalar completo [24_equipo_invitaciones.sql](24_equipo_invitaciones.sql) una sola vez como `postgres`, después de SQL23. Agrega administración protegida de operadores, invitación por correo/token, aceptación, revocación y reintento. No crea cuentas Auth, cambia contraseñas, envía correos, configura planes ni concede nuevos permisos sobre Auth. La instalación exige lectura existente del instalador para comprobar el correo confirmado propio; si falta, se detiene y no debe sustituirse por GRANT improvisados.

Retirar acceso conserva datos históricos; reincorporar necesita otra invitación. El propietario se protege contra desactivación desde este recorrido. Solo se guardan hashes de tokens, nunca secretos de invitación en tablas/recibos. Prueba desechable: `node sql/tests/check_worker_team_runtime.mjs`. Contrato propietario: [acceso y equipo](../docs/access-and-onboarding.md#9-contrato-técnico-de-equipo). No ejecutar fragmentos ni repetir instalaciones anteriores.

## SQL19–24 — Una sola actualización de operación

1. Con SQL18 y SQL14 instalados, abrir **todo** [19_24_operacion_unificada.sql](19_24_operacion_unificada.sql), copiarlo en una consulta nueva de SQL Editor y ejecutar como `postgres`. No hay valores, contraseñas ni tokens que sustituir. No guardar operaciones desde la app mientras termina la instalación.
2. Si ya ejecutaste alguno de los SQL19–24 originales, el archivo lo verifica y conserva; no vuelve a instalarlo. Admite también el recorrido válido sin SQL20, que es independiente de los ajustes. Una instalación parcial o modificada detiene la transacción, sin reemplazar objetos ni borrar historial.
3. El resultado final tiene seis columnas en `true`: `customer_records_ready`, `vehicle_photo_ready`, `workshop_settings_ready`, `communication_history_ready`, `completion_notice_ready` y `worker_team_ready`. Estas describen la verificación del catálogo instalado; no prueban correo, envío de WhatsApp, Storage ni Android.
4. Recargar la app. Clientes/vehículos muestra fichas e historial; Ajustes guarda contacto y plantillas; Equipo administra operadores e invitaciones. Los mensajes se preparan/revisan antes de compartir y nunca se presentan como enviados por abrir otra app.

Es una alternativa a ejecutar los seis archivos incrementales separados, no una nueva base. Una segunda ejecución de este unificado solo verifica una instalación reconocida y no cambia registros. El archivo no contiene seeds ni cuentas, no configura Auth/Storage ni envía correos/mensajes. Mantiene el requisito de lectura existente del instalador sobre su propia identidad Auth; ante permiso insuficiente, detenerse sin ampliar permisos.

La verificación compara código/ownership/configuración de funciones, columnas/restricciones/índices/políticas, roles, grants y límites de acceso. También rechaza objetos adicionales dentro de esas familias. Una divergencia no se corrige eliminando la comprobación: revisar el diagnóstico y la definición instalada. El catálogo de referencia se verifica en PostgreSQL local desechable; deparsers u objetos administrados distintos en Supabase requieren revisión, no se declaran compatibles por una prueba local.

Las listas de grants se ordenan explícitamente con `COLLATE "C"` para que la configuración regional de cada base no cambie su orden. Esta normalización conserva la comparación exacta, las entradas duplicadas y la opción de delegar permisos; no modifica ACL ni acepta permisos adicionales.

La obligatoriedad de columnas se verifica con `pg_attribute.attnotnull` en los hechos `column:`. No se duplica como una restricción nombrada `contype='n'`: [PostgreSQL 17](https://www.postgresql.org/docs/17/catalog-pg-constraint.html) representa `NOT NULL` de tablas únicamente en `pg_attribute`, mientras [PostgreSQL 18](https://www.postgresql.org/docs/18/catalog-pg-constraint.html) también lo registra en `pg_constraint`. Se siguen comparando CHECK, claves primarias/únicas/foráneas y exclusiones, y se rechaza cualquier cambio de nulabilidad.

**Mantenimiento local:** los SQL19–24 originales siguen siendo la fuente del código. Regenerar con `node sql/tests/generate_operation_bundle.mjs`; comprobar reproducción exacta con `node sql/tests/generate_operation_bundle.mjs --check`. Estos comandos requieren el runtime PGlite local de pruebas, no conectan a Supabase. Efectos y recuperación: `node sql/tests/check_operation_bundle_runtime.mjs`. No editar manualmente el SQL incrustado ni su evidencia de catálogo.

**Si falla la verificación del catálogo:** el archivo actualizado incluye `DETAIL` con la versión, collation y diferencia de metadatos. Para listas de permisos, `missing` indica entradas faltantes y `unexpected` entradas adicionales, conservando duplicados y la opción de delegar permisos. Ambas listas vacías con cantidades iguales indican una diferencia de orden, no acreditan compatibilidad por sí solas. Copiar el archivo completo actualizado en una consulta nueva como `postgres` y compartir el error completo. La versión actual también incluye ese diagnóstico en el mensaje principal después de `[diagnostic-v2]`, para editores que no muestran `DETAIL`; no añadir grants manuales, repetir SQL00–18 ni quitar la comprobación. La instalación solo alcanza `commit` si todas las comprobaciones pasan.

