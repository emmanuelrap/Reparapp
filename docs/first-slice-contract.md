# Contrato técnico del primer corte — recepción

**Documento:** contrato de datos y operaciones del recorrido de recepción en Supabase. Estado de implementación y verificación en el [plan técnico](implementation-plan.md).
**Fecha:** 2026-10-05.  
**Etapas:** I-01 a I-04 del [plan](implementation-plan.md).  
**Fuentes:** [alcance](product-scope.md), FL-01/FL-12 de [flujos](functional-flows.md), M-01/M-02/M-03 de [pantallas](mobile-navigation.md) y [diseño técnico](supabase-data-design.md).

Este documento define el diccionario y contratos del recorrido. Los límites de longitud/paginación son restricciones técnicas, no condiciones comerciales. Servicios e insumos tienen su [contrato propio](job-items-contract.md); pagos, archivos y transiciones pertenecen a sus módulos.

## 1. Dentro y fuera del corte

**Incluye:** acceso identificado; negocio y membresía; cliente existente/nuevo; vehículo existente/nuevo; recepción consistente con servicios solicitados opcionales; listado/detalle; edición de campos del trabajo; historial; reintento y conflicto.

**Excluye:** pagos, ejecución de servicios, materiales, cálculos/garantías, entrega, cambios de estado, adjuntos y llamadas de IA/WhatsApp. Foto ausente se representa con identificación textual. La foto y recuperación de carga se implementan en I-05, no se dan por comprobadas aquí. Este corte no es el piloto V1 completo.

## 2. Diccionario físico

### Convenciones del corte

- UUID PK generada en servidor para cada fila. Todas las filas de dominio referencian `businesses.id`; referencias entre filas de dominio incluyen `business_id`. No confiar solo en RLS para pertenencia.
- Auditoría común de `customers`, `vehicles` y `jobs`: `created_at/updated_at timestamptz NOT NULL` asignados por servidor, `created_by/updated_by uuid NOT NULL` referenciando usuario de Auth, `version integer NOT NULL DEFAULT 1 CHECK > 0`.
- `customers` y `vehicles`: `archived_at timestamptz NULL`. No borrar registros referenciados.
- Textos obligatorios recortados/no vacíos; opcionales vacíos se normalizan a NULL. Límites explícitos y sin truncamiento silencioso. `text` más `CHECK char_length` en BD.
- `UNIQUE(business_id,id)` en filas con ID que son destino de FK compuesta. Timestamps de auditoría no son horas de atención.

### `businesses`

| Columna | Tipo / nulabilidad | Restricción/default |
| --- | --- | --- |
| `id` | uuid, no nulo | PK |
| `name` | text, no nulo | 1–200 caracteres tras trim |
| `industry` | text, no nulo | `workshop` para el piloto; no declarar otros giros soportados |
| `currency` | text, no nulo | `MXN` en este corte |
| `timezone` | text, no nulo | IANA validada contra zonas de Postgres; configuración explícita pendiente de confirmar |
| `created_at`, `updated_at` | timestamptz, no nulos | servidor |

No se permite crear negocios desde `receive_job`. La provisión del negocio y sus accesos es una operación administrativa separada del alta del trabajo.

### `business_members`

| Columna | Tipo / nulabilidad | Restricción/default |
| --- | --- | --- |
| `id` | uuid, no nulo | PK |
| `business_id` | uuid, no nulo | FK negocio, DELETE RESTRICT |
| `user_id` | uuid, no nulo | FK `auth.users.id`, DELETE RESTRICT |
| `role` | text, no nulo | CHECK `owner` / `operator` |
| `is_active` | boolean, no nulo | default true; asignación controlada |
| `created_at`, `updated_at` | timestamptz, no nulos | servidor |

UNIQUE `(business_id,user_id)`. Solo provisión/administración autorizada modifica membresías. Usuario de Auth ≠ cliente del taller.

### `customers`

Auditoría común + `id/business_id` y archivo lógico. FK negocio DELETE RESTRICT.

| Columna propia | Tipo / nulabilidad | Restricción |
| --- | --- | --- |
| `name` | text, no nulo | 1–200 caracteres; no UNIQUE |
| `phone` | text, nulo | hasta 40; no UNIQUE ni obligatoriedad; normalización para envío futuro fuera de este corte |
| `address` | text, nulo | hasta 500 |
| `internal_note` | text, nulo | hasta 4000; interna |

### `vehicles`

Auditoría común + `id/business_id` y archivo lógico. FK negocio DELETE RESTRICT. Incluye cliente asociado mediante FK compuesta; no acredita titularidad legal ni reasigna el historial al cambiar la asociación.

| Columna propia | Tipo / nulabilidad | Restricción |
| --- | --- | --- |
| `customer_id` | uuid, nullable solo para antecedentes sin asociación definida | FK `(business_id,customer_id)` a customers, DELETE RESTRICT. Obligatorio para vehículos nuevos creados por recepción; no se acepta desde el payload del vehículo. |
| `description` | text, no nulo | 1–200; identificativa, sin placa/VIN obligatorio |
| `brand`, `model` | text, nulos | hasta 100 cada uno |
| `plate` | text, nulo | hasta 30; no UNIQUE ni prueba de propiedad |
| `internal_note` | text, nulo | hasta 4000 |

Foto aún no tiene columna de URL pública o campo obligatorio; su asociación se añade en I-05 mediante adjuntos.

### `jobs`

Auditoría común + `id/business_id`. FK negocio DELETE RESTRICT.

| Columna propia | Tipo / nulabilidad | Restricción/default |
| --- | --- | --- |
| `customer_id` | uuid, no nulo | FK compuesta a cliente del mismo negocio, DELETE RESTRICT |
| `intake_reason` | text, no nulo | 1–2000; no reemplazarlo con diagnóstico |
| `diagnosis` | text, nulo | hasta 4000; dato posterior separado |
| `internal_note` | text, nulo | hasta 4000; interna |
| `status` | text, no nulo | DEFAULT `new`; CHECK de seis códigos técnicos |
| `estimated_duration_minutes` | integer, nulo | >0 si conocida; no agenda laboral |
| `planned_delivery_date` | date, nulo | fecha prevista, nunca entrega efectiva |

Códigos de estado futuros: `new`, `in_progress`, `blocked`, `completed`, `delivered`, `cancelled`; sus significados/transiciones pertenecen al alcance. En este corte las operaciones únicamente crean/conservan `new`: no existe RPC de cambio de estado. Fecha efectiva, lectura de uso, intervención relacionada e importes se añaden en sus etapas; no agregar columnas de saldo o garantía sin su contrato.

### `job_vehicle_details`

| Columna | Tipo / nulabilidad | Restricción |
| --- | --- | --- |
| `business_id` | uuid, no nulo | FK negocio |
| `job_id` | uuid, no nulo | PK; FK `(business_id,job_id)` a jobs |
| `vehicle_id` | uuid, no nulo | FK `(business_id,vehicle_id)` a vehicles |

FKs DELETE RESTRICT. Exactamente una extensión por trabajo de taller: `receive_job` inserta ambas filas en una transacción y no hay escrituras directas que salten ese contrato. No exigir esta extensión a todos los giros futuros mediante una columna universal de jobs.

### `job_events`

| Columna | Tipo / nulabilidad | Restricción |
| --- | --- | --- |
| `id`, `business_id` | uuid, no nulos | PK y negocio; UNIQUE compuesto |
| `job_id` | uuid, no nulo | FK compuesta a jobs, DELETE RESTRICT |
| `event_type` | text, no nulo | `job_received` / `job_details_updated` en este corte |
| `actor_user_id` | uuid, no nulo | FK Auth; derivado de sesión |
| `occurred_at` | timestamptz, no nulo | servidor |
| `job_version` | integer, no nulo | >0; versión producida por el efecto |
| `reason` | text, nulo | hasta 1000; obligatorio al corregir motivo/diagnóstico ya guardados |
| `data` | jsonb, no nulo | objeto validado, no solicitud completa ni secretos |

Unicidad `(business_id,job_id,job_version)` en este corte: un evento por creación/edición efectiva. Creación guarda referencias mínimas. Edición guarda solo campos cambiados y valores antes/después, internos y autorizados; no copiar el payload a logs externos. No-op no produce otra versión/evento. Historial append-only.

### `operation_receipts`

Tabla **privada**, no expuesta por API de lectura; schema `private`, sin RPC administrativa pública.

| Columna | Tipo / nulabilidad | Restricción |
| --- | --- | --- |
| `id`, `business_id` | uuid, no nulos | PK y FK negocio |
| `actor_user_id` | uuid, no nulo | FK Auth |
| `operation_type` | text, no nulo | `receive_job` / `update_job_details` |
| `operation_key` | uuid, no nulo | identidad de intención generada por app |
| `request_hash` | text, no nulo | SHA-256 canónico en servidor, formato hex validado |
| `result` | jsonb, no nulo | Reserva interna `{}` durante la transacción; la función exige sustituirla por resultado completo antes del retorno/commit. IDs/versión mínima, no snapshot completo de datos personales |
| `created_at` | timestamptz, no nulo | servidor |

UNIQUE `(business_id,actor_user_id,operation_type,operation_key)`. La reserva/resultados se confirman juntos con el dominio; una solicitud fallida revierte su reserva. No persistir recibos incompletos como éxitos. Al devolver un recibo se revalida acceso actual al origen; revocación de membresía también impide replay.

### Índices iniciales

- Membresía `(user_id,business_id)` para acceso y UNIQUE ya descrita.
- Clientes/vehículos `(business_id,archived_at,id)`; búsqueda por nombre/descr./teléfono acotada al negocio. No añadir trigram/full-text sin evidencia de volumen.
- Jobs `(business_id,created_at DESC,id DESC)`, `(business_id,status,created_at DESC,id DESC)` y `(business_id,customer_id)`.
- Vehículos `(business_id,customer_id,archived_at,created_at,id)` para relación/lookup/FK. Extensión `(business_id,vehicle_id,job_id)` para historial y última recepción por vehículo.
- Eventos `(business_id,job_id,occurred_at,id)` más unicidad de versión. Recibos: índice de unicidad.
- Verificar índices de columnas de FK y plan de consultas al redactar SQL, no asumir que una FK crea índice de consulta.

### Selección de vehículos del cliente

`customer_vehicle_options` es una vista `security_invoker=true`, SELECT exclusivo para authenticated. Expone columnas de vehicles y `last_received_at`, máximo created_at de jobs del cliente actual enlazados a ese vehículo; no almacena otra fecha ni modifica auditoría de una ficha por usarla. Las tres tablas subyacentes conservan RLS del llamante.

La consulta filtra negocio, cliente y archived_at nulo; presenta una lista directa sin buscador, orden `last_received_at DESC NULLS LAST, created_at ASC, id ASC`, y límite 51 (50 visibles con indicación de truncado). Así el primer elemento es el último utilizado; sin antecedentes, el primero registrado. Un borrador recuperado no se autoselecciona de nuevo. El autoselector se activa solo al cambiar explícitamente cliente o al elegir vehículos guardados, y no sustituye una selección manual, datos nuevos capturados o intención congelada. Las respuestas de otro cliente no pueden seleccionar ni mostrar su vehículo.

SQL 07 asocia antecedentes solo si el historial completo registra un único cliente; con varios o sin trabajos, deja customer_id NULL y reporta cantidad pendiente. La asignación/transferencia posterior requiere administración explícita y no pertenece a esta pantalla; nunca se cambia jobs.customer_id o job_vehicle_details para actualizar la asociación vigente. La asociación es contacto operativo, no prueba de propiedad legal.

```mermaid
erDiagram
  CUSTOMERS ||--o{ VEHICLES : "cliente asociado"
  CUSTOMERS ||--o{ JOBS : "cliente de la visita"
  VEHICLES ||--o{ JOB_VEHICLE_DETAILS : "vehículo de la visita"
  JOBS ||--|| JOB_VEHICLE_DETAILS : "recepción"
```

## 3. Contrato `receive_job`

Contrato de operación `public.receive_job(p_request jsonb) → jsonb`. Rechazar campos desconocidos y combinación ambigua de existente/nuevo.

```json
{
  "business_id": "00000000-0000-4000-8000-000000000001",
  "operation_key": "00000000-0000-4000-8000-000000000101",
  "customer": { "mode": "new", "name": "Nombre del cliente" },
  "vehicle": { "mode": "new", "description": "Descripción del vehículo" },
  "intake_reason": "Se trajo por un ruido"
}
```

### Entrada

- `business_id`, `operation_key`: UUID obligatorios; usuario/rol se derivan de sesión, nunca de payload.
- Cliente: `mode=existing` + `id`, **o** `mode=new` + `name` y opcionales `phone/address/internal_note`. Existente no acepta datos para actualizar su ficha.
- Vehículo: `mode=existing` + `id`, **o** `mode=new` + `description` y opcionales `brand/model/plate/internal_note`. Existente no acepta datos para actualizar ficha.
- `intake_reason` obligatorio; `internal_note`, `estimated_duration_minutes`, `planned_delivery_date` opcionales. Se validan según diccionario.
- No aceptar actor, estado, entrega efectiva, pago, catálogo, diagnóstico por IA o vínculo de foto como si fueran parte de recepción.

### Efecto transaccional

1. Verificar Auth, membresía activa y negocio de taller permitido; denegar de forma genérica referencias inexistentes/ajenas.
2. Normalizar entrada y obtener hash canónico incluyendo versión de contrato; reclamar clave única. Mismo hash retorna recibo autorizado, distinto hash produce conflicto de idempotencia.
3. Validar cliente existente activo del negocio. Un vehículo existente debe estar activo y asociado exactamente a ese cliente; una ficha ajena/sin asociación se rechaza como REFERENCE_UNAVAILABLE, con rollback completo. El vehículo nuevo se asocia al cliente creado o seleccionado dentro de la misma transacción, sin deduplicar por homónimo/placa.
4. Crear jobs versión 1, extensión, servicios solicitados explícitos si existen y evento de recepción. No inventar servicios, pagos o una tienda para satisfacer campos.
5. Confirmar recibo con IDs y versión mínima dentro de la misma transacción.

### Resultado

```json
{
  "ok": true,
  "data": {
    "job_id": "00000000-0000-4000-8000-000000000201",
    "customer_id": "00000000-0000-4000-8000-000000000202",
    "vehicle_id": "00000000-0000-4000-8000-000000000203",
    "job_version": 1,
    "status": "new"
  },
  "replayed": false
}
```

Replay devuelve los IDs/versión **del efecto original**, no una foto actual del trabajo. Después leer detalle actual; un replay no restaura estado/versiones anteriores. Misma intención conserva clave aunque se pierda la respuesta; una nueva recepción intencional genera otra.

## 4. Contrato `update_job_details`

Contrato de operación `public.update_job_details(p_request jsonb) → jsonb`.

Entrada obligatoria: `business_id`, `job_id`, `operation_key`, `expected_version > 0`, `changes` objeto no vacío; `reason` cuando se corrige motivo/diagnóstico existente. Campos permitidos en `changes`: `intake_reason`, `diagnosis`, `internal_note`. Omitido conserva; NULL limpia un opcional. No cambiar cliente, vehículo, negocio, actor, estado o pagos mediante esta función. La entrega estimada usa `update_job_followup`; el registro de horas queda fuera del recorrido vigente.

Secuencia: autorización → normalización/hash → búsqueda/reserva de recibo → bloqueo del trabajo → comparar versión → validar cambios/motivo → actualizar versión y auditoría/evento si existe diferencia → recibo. Comparar recibo antes del conflicto de versión para recuperar una edición ya confirmada. Si son idénticos los datos, resultado no-op sin nueva versión/evento, conservando recibo de la intención.

Resultado: `ok=true`, `data={job_id,job_version,changed,changes}`, `replayed`; `changes` devuelve la proyección normalizada exacta solicitada. Ejemplo de conflicto: error de dominio `VERSION_CONFLICT`; no escribir cambios, y la app conserva captura y relee el registro actual. No sobrescribir silenciosamente ni mezclar campos automáticamente.

En el detalle, Diagnóstico es opcional y separado del motivo de ingreso. Máximo4,000 caracteres Unicode; corrección de un diagnóstico previo exige motivo hasta1,000. El borrador se aísla por persona/taller/trabajo y conserva la versión inicial; una intención incierta congela texto, motivo y clave hasta confirmar su resultado. Rechazo confirmado libera la intención, no la captura. Un conflicto exige revisar/descartar explícitamente antes de empezar desde la versión actual. Entregados/cancelados quedan solo para consulta; replay autorizado puede recuperar una operación previa sin reabrirlos. Hasta600 eventos por trabajo.

`search_workshop_jobs({business_id,term,status,cursor})` busca literalmente por nombre del cliente, descripción o placa del vehículo, hasta200 caracteres. `%`, `_` y `!` son datos, no comodines. Ejecuta como invocador bajo RLS; solo miembros activos con perfil. Estado y búsqueda se aplican antes del límite21:20 visibles y uno para siguiente página. Cursor conserva timestamp con microsegundos e ID; orden descendente de ambos. Incluye trabajos cerrados y fichas archivadas para consulta histórica, sin permitir seleccionarlas en recepciones nuevas. Cambiar estado conserva la búsqueda y reinicia la página. SQL25 no habilita escritura directa del cliente.

## 5. Lectura y contrato de errores

### Lecturas autorizadas

- Lista: filtro negocio, búsqueda acotada y estado; límite inicial 20, máximo 50, orden estable `created_at DESC,id DESC` y cursor de ambos campos. Campos de tarjeta derivados de cliente/vehículo/trabajo; foto no disponible en este corte.
- El adaptador de listado actual solicita21 filas para mostrar20 y decidir si hay siguiente página. Valida todas las filas, incluida la adicional, antes de publicar contenido o cursor: negocio/relaciones, estado y filtros de historial, IDs únicos y orden descendente estricto posterior al cursor recibido, conservando microsegundos. Una respuesta excesiva o inconsistente produce `INVALID_DATA`, no una página parcial. Esto complementa RLS; no sustituye la autorización del servidor.
- Detalle: trabajo del negocio con cliente, vehículo y eventos autorizados (consulta hasta601 y máximo600, sin truncamiento silencioso). Sin registros de otros trabajos o secretos. Datos internos no son respuesta para un cliente final.
- Búsqueda cliente: nombre/teléfono, incluye contexto para reconocer homónimos; solo fichas no archivadas al seleccionar.
- Selección vehículo: lista directa sin buscador de las fichas asociadas al cliente seleccionado; sugerir la última utilizada o la primera registrada, permitir cambiarla o registrar una nueva.
- Adaptador mock y Supabase devuelven los mismos tipos de dominio; paginación/conflictos también existen en mocks. Endpoints o views adicionales se justifican al implementar, no se inventan como existentes.

### Errores de dominio

| Código | Efecto | Recuperación |
| --- | --- | --- |
| `AUTH_REQUIRED` | Sin sesión válida | Reautenticar conservando captura de forma segura |
| `ACCESS_DENIED` | Sin membresía activa/negocio permitido | No revelar datos ni existencia del origen |
| `VALIDATION_ERROR` | Campo inválido/extra/límite | Identificar campo seguro; no truncar ni crear filas parciales |
| `REFERENCE_UNAVAILABLE` | Referencia ausente/archivada/ajena | Misma respuesta genérica para referencias; elegir ficha permitida |
| `IDEMPOTENCY_CONFLICT` | Clave reutilizada con payload distinto | No reenviar como misma intención; revisar el resultado previo autorizado |
| `VERSION_CONFLICT` | Registro actualizado desde otra captura | Releer y resolver manualmente; preservar cambios locales |

Errores de validación se producen antes de escribir. Errores detectados tras reserva deben abortar la transacción completa mediante excepción controlada; el adaptador traduce el error del SDK/SQL a `DomainError {code, field?, retryable}` sin mostrar SQL, IDs ajenos o mensaje interno. No devolver `ok=false` dejando una transacción con escrituras parciales. Los detalles de transporte se validan con Supabase real al implementar.

Timeout/desconexión es resultado **incierto**, no confirmación de fallo en BD: conservar intención/clave y recuperar con el mismo payload. No prometer entrega exactamente una vez en un canal externo; este contrato evita duplicación del efecto transaccional local.

El borrador de recepción comprueba identidad y negocio antes de escribir, no solo al recuperar. Si contiene intención, su negocio y clave deben coincidir con la captura; una escritura con alcance ajeno se rechaza sin reemplazar el borrador existente. Esta protección local no sustituye la autorización remota.

## 6. Grants y políticas del corte

| Recurso | `anon` | `authenticated` | Ruta de escritura |
| --- | --- | --- | --- |
| `businesses` | Ninguno | SELECT solo negocios con membresía activa | Provisión autorizada |
| `business_members` | Ninguno | SELECT de membresías propias activas; no editar roles | Provisión autorizada |
| Clientes/vehículos/jobs/extensión/eventos | Ninguno | SELECT de filas con membresía activa del negocio | RPC específica; sin INSERT/UPDATE/DELETE directos |
| `private.operation_receipts` | Ninguno | Sin lectura/escritura ni schema expuesto | Funciones controladas |
| RPC recepción/edición | Sin EXECUTE | EXECUTE, con controles internos | Transacción autorizada |

RLS se aplica a las ocho tablas, incluida la privada. La policy de `business_members` consulta únicamente `user_id = auth.uid()` e `is_active`, sin otras tablas; las seis policies restantes consultan esa membresía protegida. Para el acceso inicial con perfiles, también exigen que exista el perfil propio; consultar `profiles` no depende de membresías y no crea recursión. No requiere helper privilegiado ni dependencia circular de policies. `private.is_known_timezone` es `security invoker` y valida el CHECK de zona horaria; sin EXECUTE para roles API.

Recepción/edición requieren escritura que la app no tiene directa: funciones `security definer` auditables con `search_path=''`, objetos cualificados, propietario de mínimos privilegios y autorización explícita en cada origen. Revocar EXECUTE por defecto de PUBLIC/anon y conceder solo a authenticated; ninguna credencial privilegiada llega a Expo. Los grants del propietario y schema privado deben permitir solo el trabajo necesario.

La matriz especifica los permisos requeridos por las operaciones. La disponibilidad de cada RPC/archivo SQL se registra en el plan técnico y en la guía de instalación. Los defaults y CHECK de tabla no sustituyen auditoría de actor/versiones, coherencia de recepción o gestión de recibos: esas responsabilidades pertenecen a las funciones transaccionales.

Comprobar tenant en FKs y dentro de las funciones incluso cuando el dueño pueda saltar RLS. No usar metadatos editables del usuario para asignar negocio/rol. La eliminación de una cuenta o negocio requiere estrategia de retención futura, no cascada sobre antecedentes. El mecanismo de administración real se delimita antes del piloto.

### Identidad del rol interno de recepción

`work_tracking_receiver` no necesita acceso al esquema administrado `auth` ni a sus tablas. La RPC y sus dieciséis policies obtienen el sujeto mediante `private.request_actor_id()`, función `STABLE SECURITY INVOKER` con search_path vacío y EXECUTE exclusivo del receptor. Lee `request.jwt.claim.sub` o el `sub` de `request.jwt.claims`, contexto establecido por PostgREST después de verificar el JWT; no utiliza actor del payload, rol de metadata o `user_metadata`. La identidad ausente se rechaza y no se concede autorización por conocer un UUID.

Las policies de lectura del cliente conservan `auth.uid()` bajo el rol `authenticated`, que sí dispone del acceso correspondiente. El helper no es un endpoint público, no consulta Auth y no introduce otro definer. La firma, el rol sin login/bypass, el control de pertenencia y el recibo idempotente de `receive_job` se mantienen. La reparación incremental está en SQL 06; instrucciones y recuperación pertenecen a la guía SQL.

## 7. Verificación del contrato en base de datos

| ID técnico | Preparación/acción | Efecto a comprobar | SC |
| --- | --- | --- | --- |
| R-01 | Cliente/vehículo nuevos, mínimos | Un conjunto consistente y evento; sin pago de cero | SC-02, SC-07 |
| R-02 | Fichas existentes A | Relaciones correctas sin modificar fichas | SC-01 |
| R-03 | Misma clave/payload dos veces y en paralelo | Un solo efecto/recibo; IDs iguales | SC-05 |
| R-04 | Cambiar payload con misma clave | Conflicto sin efecto extra | SC-05 |
| R-05 | Referencia B o clave de recibo ajeno desde A | Sin datos ni relaciones cruzadas | SC-38 |
| R-06 | Nombre vacío/campo extra/longitud excedida | Error, cero filas parciales | SC-02, SC-04 |
| R-07 | Fallo controlado después de insertar cliente | Rollback completo; siguiente intento válido no encuentra restos | SC-04, SC-05 |
| R-08 | Respuesta perdida tras commit | Mismo intento recupera IDs, sin duplicados | SC-05 |
| R-09 | Edición con versión antigua y no-op | Conflicto preserva captura; no-op sin evento/versión extra | SC-39 |
| R-10 | Edición confirmada con respuesta perdida | Replay antes de conflicto; leer detalle actual | SC-39 |
| R-11 | Anónimo, sin membresía e inactiva; INSERT/UPDATE directo | Acceso/reasignación/estado protegidos denegados | SC-38, SC-47 |
| R-12 | Clientes homónimos, vehículo sin foto | Selección reconocible y listado paginado estable | SC-03, SC-37 |

Preparar los registros mediante INSERT en la base conforme a la [guía de validación](database-validation.md). Las identidades se gestionan mediante Supabase Auth, no inventando filas internas. R-07 requiere un mecanismo de fallo exclusivo de validación, nunca un parámetro público para saltar controles. Los casos de archivos requieren su módulo correspondiente. La ejecución y resultados de R-01 a R-12 se registran en el plan técnico.

## 8. Requisitos de implementación

| ID | Requisito técnico |
| --- | --- |
| G-01 | Payloads, diccionario y permisos respetan este contrato y las reglas funcionales |
| G-02 | Proyecto y destino identificados; estructura existente examinada antes de adaptar SQL |
| G-03 | Sesión y recuperación de captura separadas por identidad/negocio, sin pérdida silenciosa |
| G-04 | Negocio, zona horaria y accesos provisionados explícitamente; sin UUID de usuario inventados |
| G-05 | SQL de tablas/operaciones, permisos y casos R-01 a R-12 comprobados contra la base |

El estado de estos requisitos pertenece al [plan técnico](implementation-plan.md), no a la especificación. La ejecución manual sigue la [guía SQL](../sql/README.md); la documentación no constituye evidencia de aplicación en un proyecto.

Referencias primarias: [Supabase: funciones y privilegios](https://supabase.com/docs/guides/database/functions), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [CLI y entorno local](https://supabase.com/docs/guides/local-development/cli/getting-started).

## 8. Servicios solicitados en recepción

`receive_job` acepta `requested_services` opcional (0–20). Cada entrada contiene `service_template_id` UUID nullable, `name` obligatorio hasta200, `description` nullable hasta2000, `unit_price_cents` entero nullable hasta100000000 y `warranty_months/coverage/exclusions` opcionales con límites del [contrato de conceptos](job-items-contract.md). Rechazar campos desconocidos, incluidos actor, negocio y estado dentro de la entrada.

- Sin catálogo: captura libre, sin crear plantilla automáticamente. Desde catálogo: copiar valores a un snapshot editable; validar referencia del mismo taller. Modificar la copia no cambia la plantilla.
- Cada servicio solicitado se inserta en `job_items` con quantity_milli1000, unitservicio y service_statusrequested. No acredita diagnóstico, autorización, realización ni entrega; no inicia garantía de mano de obra.
- Cliente, vehículo, trabajo, relación, servicios, evento recibido versión1 y recibo forman una única transacción. Falla en cualquiera revierte todo. No encadenar varias llamadas a `add_job_item` después de recibir.
- Ausente o array vacío se omite del request normalizado/hash. Los recibos anteriores conservan identidad y replay. Con servicios el hash incluye snapshots y orden; cambiar lista/precio con misma clave produce conflicto.
- Resultado conserva IDs anteriores y agrega `requested_service_ids` solo si hay servicios. La app exige tantos UUID únicos como entradas antes de limpiar captura; ausencia o respuesta parcial conserva intención incierta.
- Borrador schema_version1 admite `requestedServices` opcional. Capturas antiguas siguen válidas; campos parciales de nuevas filas sobreviven regreso/cierre. Una intención pendiente congela lista y precios junto con el resto del trabajo.

SQL incremental: [09](../sql/09_servicios_en_recepcion.sql), requiere08. Instalación manual en [guía SQL](../sql/README.md#servicios-solicitados-al-recibir-sql-09). Estado/verificación en el plan, no en este contrato.

## Mantenimiento de fichas de cliente y vehículo

La RPC `edit_customer_record` (SQL19) actualiza solo los datos descriptivos de una ficha activa. Propietario y operador con perfil y membresía activos pueden editar. No acepta cambios de negocio, identidad, creador, cliente asignado al vehículo ni referencias de trabajos. Los datos de la ficha son actuales: corregir nombre/teléfono se refleja al consultar trabajos que la referencian; servicios, importes, condiciones y relaciones históricas no se reescriben.

Payload: `business_id`, `operation_key`, `kind` (`customer`/`vehicle`), `record_id`, `expected_version`, `fields`. Cliente: nombre requerido (200), teléfono opcional (40), domicilio (500), nota interna (4000). Vehículo: identificación requerida (200), marca/modelo (100 cada uno), placa (30), nota interna (4000). Longitudes en caracteres; texto recortado, opcionales vacíos se normalizan a null. Teléfono sigue siendo contacto textual, no una promesa de destinatario WhatsApp válido.

Respuesta: `ok`, `replayed`, `data:{kind,entry,changed}`. Versión esperada obligatoria, incremento solo ante cambio; operación/actor/negocio fijan recibo con hash canónico. Repetición idéntica devuelve respuesta original; otros datos con la misma intención fallan. Recibo, actualización y auditoría privada antes/después son atómicos. Auth/membresía se comprueban también antes de replay. No concede UPDATE directo al cliente.

Historial: consulta paginada de20 trabajos por cliente; por vehículo añade filtro en la relación `job_vehicle_details!inner` y valida correspondencia al decodificar. No se filtran solo los resultados de una página ya cargada. Conserva estados entregados/cancelados. Búsqueda de clientes por nombre/teléfono, máximo50 resultados visibles con aviso de truncamiento. Vehículos del cliente se listan sin buscador, por último uso; no se puede transferir un auto a otro cliente desde esta edición.

Borrador local aislado por persona/negocio/tipo/ficha. Guardado incierto congela intención y ofrece reintento, incluso tras volver a entrar; una denegación de versión confirmada permite conservar o descartar captura y consultar la ficha actual. No rebase silencioso sobre datos ajenos.

Si el guardado se confirmó pero falló la limpieza local, se solicita recuperar la captura antes de continuar. Si la relectura confirma que ya no hay borrador, se cierra el editor y se vuelve a la ficha que se está reconsultando, sin reconstruir una edición con datos anteriores. Si existe una captura, se conserva; si no puede leerse, continúa el bloqueo.
