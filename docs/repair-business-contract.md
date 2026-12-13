# Reparación y mantenimiento: registro y personalización

La app administra **trabajos sobre bienes reparables**: cliente, equipo o artículo, motivo, servicios, insumos, pagos, seguimiento, entrega y garantías. El giro es una configuración del negocio, no una app diferente ni un permiso.

## 1. Giros disponibles

El formulario permite buscar y seleccionar un giro, agrupado para reconocerlo rápidamente. La lista cubre especialidades compatibles, no pretende ser un censo exhaustivo ni acredita demanda comercial.

| Grupo | Opciones |
| --- | --- |
| Vehículos | Automóviles y camionetas; motocicletas y motonetas; camiones y vehículos de trabajo; bicicletas; bicicletas eléctricas y scooters. |
| Dispositivos | Celulares y tabletas; computadoras y laptops; consolas y videojuegos; drones; cámaras y fotografía; audio, televisión y electrónica; impresoras y equipos de oficina; redes y equipos de comunicación. |
| Equipos | Electrodomésticos; refrigeradores y refrigeración; aires acondicionados; herramientas eléctricas; motores pequeños y jardinería; maquinaria industrial; equipos agrícolas; bombas de agua e hidráulica; máquinas de coser. |
| Artículos | Instrumentos musicales; relojes y joyería; calzado, bolsos y piel; muebles y restauración; otra reparación o mantenimiento. |

**Registro canónico:** `apps/mobile/src/domain/repair-sectors.ts`, 27 identificadores estables. El CHECK de SQL26 debe coincidir con ese registro. No crear opciones libres que el servidor no pueda validar.

### Criterio de selección

Las familias se contrastaron con las industrias publicadas por [RepairDesk](https://www.repairdesk.co/) y [BytePhase](https://bytephase.com/industries/). La agrupación y el alcance de esta app son una decisión propia, no una copia de sus funcionalidades. El criterio común es recibir o identificar un bien, intervenirlo y conservar su historial.

No incluye clínicas, entrenadores, expedientes médicos, citas, rutas de técnicos, certificaciones industriales, gestión de empeños ni contabilidad de joyería. Elegir un giro no habilita esas capacidades. Los trabajos a domicilio pueden identificar el equipo, pero no cuentan con un módulo de visitas/desplazamientos.

## 2. Registro del propietario

```mermaid
flowchart TD
    A[Bienvenida: crear cuenta de propietario] --> B[Correo y contraseña personales]
    B --> C[Supabase Auth]
    C --> D[Confirmar correo e iniciar sesión]
    D --> E[Nombre, usuario opcional, negocio, teléfono opcional, giro y zona horaria]
    E --> F[Guardar intención local sin credenciales]
    F --> G[Crear perfil si falta, negocio y membresía de propietario]
    G --> P[Guardar teléfono si se capturó, en Ajustes del negocio]
    P --> H[Entrar al negocio]
    H --> I[Invitar trabajadores desde Equipo]
    G -. respuesta no confirmada .-> F
```

- El correo es el identificador de acceso; el usuario opcional identifica el perfil, no sustituye el correo en el login.
- Nombre y nombre del negocio: obligatorios, máximo 200 caracteres. Usuario: opcional, 3–40 caracteres, minúsculas, números, punto, guion o guion bajo; empieza con letra o número y es único.
- Giro y zona horaria: obligatorios. Selector con búsqueda por ciudad o identificador IANA, sin distinguir acentos/mayúsculas. Tepic utiliza `America/Mazatlan`, seleccionada inicialmente; cada opción conserva el identificador validado. La lista utiliza zonas admitidas por el dispositivo y presets reconocibles; máximo 30 coincidencias visibles, con invitación a acotar la búsqueda. El servidor también valida la zona.
- Teléfono del negocio: opcional, máximo 40 caracteres y entre 7 y 15 dígitos; admite prefijo `+`, espacios, paréntesis, puntos y guiones. Se conserva como contacto en [Ajustes del negocio](business-settings-contract.md), no como teléfono personal de acceso ni como teléfono del cliente. No verifica posesión, crea login telefónico ni autoriza envíos.
- Auth conserva la contraseña. No se escribe en tablas públicas, borradores, recibos ni documentación.
- El servidor comprueba el correo confirmado y que la cuenta no sea anónima. La respuesta de `signUp` no demuestra por sí sola que se haya creado una cuenta nueva: [contrato oficial](https://supabase.com/docs/reference/javascript/auth-signup).
- Un perfil existente se conserva; no se reemplazan nombre o usuario al crear el primer negocio.
- Este recorrido crea **un negocio inicial por persona propietaria**. No incorpora creación de sucursales, planes, cobros, licencias ni cupos. Una persona operadora puede crear su propio negocio independiente conservando su perfil y sus otras membresías.
- Recargar después de confirmar el correo no pierde el acceso: iniciar sesión y elegir **Configurar mi negocio** si todavía no existe perfil o acceso activo. No se concede acceso a un negocio ajeno.
- La invitación de trabajador mantiene su recorrido independiente. No crea otro negocio ni concede el rol propietario.

### Guardado del contacto inicial

Se reutilizan dos operaciones existentes: `complete_owner_setup` de SQL26 crea perfil/negocio/membresía atómicamente; si hay teléfono, después `write_business_settings` de SQL21 lo guarda con versión inicial 0 y valores iniciales para los demás ajustes. **El recorrido completo son dos transacciones, no una.** No requiere migración nueva ni columna duplicada.

La intención local conserva el teléfono y la misma clave hasta confirmar ambas operaciones. Un fallo tras crear el negocio muestra que el contacto está pendiente; reintentar recupera la creación y el recibo de ajustes sin duplicar ni sobrescribir cambios posteriores. Recargar con una intención pendiente vuelve a configuración. Ante conflicto con ajustes modificados desde otra sesión, no mezclar ni sustituir valores: **Entrar y revisar teléfono en Ajustes** abandona explícitamente esa captura opcional y permite usar la edición normal versionada. Las intenciones antiguas sin teléfono mantienen su payload canónico; un teléfono vacío no escribe ajustes.

La respuesta de creación, incluso si es un error, se clasifica solo después de comprobar que sigue activa la identidad que inició la operación. Un cambio de cuenta no demuestra que la operación anterior se haya rechazado ni autoriza descartar su intención.

La misma distinción se aplica al cambiar el giro: un cambio de sesión después del envío conserva la intención, aunque un rechazo de acceso previo al envío pueda liberarla.

## 3. Giro y tipo de ficha

| Ajuste | Efecto |
| --- | --- |
| Giro del negocio | Cambia el vocabulario y el tipo inicial de las nuevas recepciones. |
| Tipo de ficha | Vehículo, dispositivo, equipo o artículo; se establece al crearla y se conserva. |
| Identificación | Descripción obligatoria; marca, modelo y serie opcionales. Placas solamente para vehículos. |
| Servicios, insumos, precios y garantías | Se capturan/configuran explícitamente; no se generan automáticamente por elegir giro. |
| Cambio de giro | Solo propietario activo, desde Ajustes del negocio; conserva fichas, capturas, servicios, pagos y garantías anteriores. |

Las bicicletas y scooters usan ficha de equipo; automóviles, motocicletas y camiones usan vehículo. La recepción permite elegir otro tipo para un negocio mixto. Las fichas existentes mantienen su tipo aunque el giro cambie. No se muestra un buscador de vehículos/equipos del cliente: se conservan opciones directas y selección inicial del primero disponible.

En un guardado pendiente, la captura permanece bloqueada para reintentar exactamente el mismo contenido. El cambio de giro no modifica una recepción ya capturada. La serie se puede editar en la ficha; una edición concurrente exige releer la versión antes de guardar.

La garantía de mano de obra comienza en la entrega; la de la pieza empieza en su compra y corresponde a la tienda. Cambiar giro o tipo inicial no modifica esa regla ni condiciones históricas.

## 4. Contrato de datos y seguridad

SQL26 es incremental y transaccional; requiere SQL24 y SQL25 y no se reinstala. Guía de ejecución: [SQL manual](../sql/README.md#registro-y-giros-sql26).

| Elemento | Contrato |
| --- | --- |
| `businesses.repair_sector` | Identificador del giro, CHECK de 27 valores; negocios anteriores empiezan en `automotive`. |
| `businesses.sector_version` | Control optimista del cambio de giro. |
| `vehicles.asset_kind`, `serial_number` | Tipo por ficha y serie opcional ≤100 caracteres; vehículos anteriores siguen siendo vehículos. |
| `complete_owner_setup` | Sesión confirmada; obtiene actor del servidor, no recibe rol, actor ni negocio arbitrarios. Crea perfil/membresía/negocio atómicamente. |
| `read_business_profile` | Lectura de giro/version con perfil y membresía activa. |
| `change_business_sector` | Propietario activo, versión esperada, operación idempotente y auditoría privada. |
| `receive_asset_job` | Conserva recepción transaccional e incorpora metadata del nuevo bien en la misma transacción. |
| `edit_asset_record` | Conserva edición de ficha y añade serie, una versión por edición y auditoría privada. |
| `search_workshop_jobs` | Amplía búsqueda literal a serie; mantiene pertenencia, paginación y contrato de lectura. |

Los nombres físicos `vehicles`, `job_vehicle_details` e `industry='workshop'` permanecen por compatibilidad; no son la clasificación comercial vigente. No renombrar tablas o IDs ni convertir registros existentes para adaptar etiquetas.

RLS y permisos permanecen activos. Las nuevas RPC públicas usan un rol limitado sin login, BYPASSRLS ni acceso al esquema Auth; el alta inicial pasa por un helper privado dedicado que verifica la identidad confirmada. No se otorgan INSERT/UPDATE directos a clientes, ni privilegios de servidor a Expo. Las membresías temporales del instalador se retiran al cerrar la instalación.

### Reintentos y recuperación

- El alta guarda una intención validada por actor. Cambio de giro y metadata usan recibos por negocio, actor, operación y UUID.
- Repetir clave y contenido devuelve el resultado existente; cambiar contenido con la misma clave se rechaza.
- Errores de transporte o respuesta inválida conservan la intención. Errores definitivos permiten corregir campos sin inventar que se guardaron.
- Storage corrupto falla cerrado: no se sustituye por una captura vacía. Limpiar una intención requiere su clave exacta.
- Revocar acceso impide usar un recibo para recuperar permisos. No se acepta autorización desde `user_metadata`.
- Si SQL falla antes de `COMMIT`, no se instala parcialmente. No borrar roles/tablas ni repetir scripts iniciales como recuperación.

## 5. Revisión y límites

Escenarios obligatorios: alta confirmada y no confirmada; campos extra maliciosos; reintento exacto; usuario ocupado; operador/negocio ajeno; cambio concurrente; fallo de auditoría con rollback; recepción de dispositivo; edición de serie; preservación de vehículo anterior; acceso revocado.

La evidencia de ejecución y lo pendiente se registran en el [plan técnico](implementation-plan.md), no se deducen de este contrato. Auth administrado, confirmación de correo, PostgREST remoto y Android requieren su recorrido real; una prueba SQL local no los acredita.
