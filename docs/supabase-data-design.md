# Diseño de datos y acceso — Supabase V1

**Documento:** arquitectura objetivo de datos y acceso. El inventario de SQL/componentes y sus verificaciones pertenece al [plan técnico](implementation-plan.md).
**Fecha:** 2026-10-05.  
**Plataforma:** Postgres + Supabase Auth + Storage privado; aplicación React Native + Expo + TypeScript + Paper.

## 1. Decisión y límites

Utilizar **Postgres + Supabase Auth + Storage privado**, con funciones transaccionales para operaciones compuestas. Implementar por recorridos; no construir todas las tablas antes de conectar recepción con la app.

El acceso inicial usa correo/contraseña de Auth, perfil personal y membresías por taller, según [Acceso y cuentas](access-and-onboarding.md). Planes, licencias e invitaciones comerciales son extensiones; esto no reduce los módulos operativos de servicios, materiales, pagos o garantías.

El [alcance](product-scope.md) conserva las reglas comerciales y estados. Este documento define el modelo objetivo; el [contrato de recepción](first-slice-contract.md) concreta su primer recorrido y el [plan](implementation-plan.md) indica el inventario implementado. No se seleccionan un plan de pago, proyecto cloud, credenciales, región, proveedor de IA o herramienta externa de automatización.

### Alternativas y tradeoffs

- **Una tabla gigante de trabajos con JSON:** menos tablas iniciales, pero dificulta relaciones, pagos, aislamiento y condiciones por pieza. No recomendada para el dominio central.
- **Tablas relacionales y funciones de negocio:** más restricciones explícitas y pruebas; facilitan historial y coherencia. Diseño del dominio.
- **Backend independiente para todo:** puede añadirse si surge una necesidad; no se justifica ahora duplicar Auth y la API de datos. Las operaciones con secretos/proveedores sí requieren ejecución de servidor.
- **Verificación persistida:** preparar antecedentes mediante INSERT y comprobar transacciones/permisos con sesiones sobre PostgreSQL; no sustituir esta evidencia por respuestas en memoria.

## 2. Convenciones

| Tema | Definición | Precaución |
| --- | --- | --- |
| Identificadores | UUID; nombres técnicos en inglés `snake_case`. UI/documentación en español. | Nombre, teléfono, placa y descripción no son claves únicas. |
| Negocio | `business_id` obligatorio en filas del dominio; `UNIQUE (business_id, id)` para referencias compuestas. | Una referencia debe pertenecer al mismo negocio, aunque se conozca su UUID. |
| Auditoría | `created_at`, `updated_at`, actor autorizado y `version` en agregados editables; fechas técnicas `timestamptz`. | El servidor asigna actor/fechas; no confiar en valores arbitrarios enviados por la app. |
| Fechas de negocio | Fecha de compra y entrega efectiva explícitas; distinguir fecha prevista de efectiva. Propuesta de `date` cuando solo se conoce el día. | Zona horaria del negocio y cálculo de meses requieren P-02; no inventar hora o vencimiento. |
| Dinero | MXN; propuesta `numeric(14,2)` para importes, nunca `float`. Nulo significa desconocido, cero solo valor confirmado. | Precisión, límites, redondeo y entradas numéricas se cierran antes de implementar pagos, según P-03. |
| Cantidad | Propuesta `numeric(12,3)` positiva y unidad explícita. | Series/condiciones diferentes requieren registros separados; no tratar cantidad como stock. |
| Archivo lógico | `archived_at` en fichas reutilizables. Restricción de borrado sobre antecedentes. | Cancelar un trabajo no es archivarlo ni eliminarlo. Retención/borrado autorizado quedan en P-06. |
| Texto histórico | Copias de descripción, importes y condiciones en registros concretos; referencia de catálogo opcional. | JSON acotado puede servir para configuración/snapshot versionado, no reemplaza las relaciones centrales. |
| Concurrencia | Cambios con `expected_version`; rechazar versiones viejas y conservar captura. | No usar `updated_at` de la app como única protección. |

## 3. Relaciones principales

```text
auth.users → business_members ← businesses
auth.users → profiles (perfil personal, sin credenciales ni rol global)
businesses → customers → jobs → job_services
                             → job_materials → acquisitions
                             → payment_entries
                             → job_events / followup_notes
                             → messages → message_attempts
jobs → job_vehicle_details → vehicles → vehicle_readings
service_templates → selección → job_services (copia histórica)
article_templates + stores → article_store_terms → selección → adquisición
job_services / acquisitions → warranties → warranty_reviews
warranty_reviews → intervención relacionada (otro jobs)
evento de dominio → automation_tasks → mensaje preparado / internal_notices
filas autorizadas → attachments → objeto privado de Storage
```

Las flechas no autorizan cascadas de borrado. Una adquisición puede existir sin material/trabajo cuando corresponde a una herramienta del taller. No hay inventario, órdenes de compra o cuentas por pagar.

## 4. Modelo por módulo

Los campos indicados describen intención y restricciones esenciales; el SQL exacto se prepara por etapa, no se ejecuta desde este documento. El [contrato de recepción](first-slice-contract.md) es propietario de su diccionario físico, payloads y grants; el [contrato de perfiles](access-and-onboarding.md#8-perfil-de-usuario-contrato-físico-inicial) lo es del perfil personal. Esta sección mantiene solo el mapa conceptual.

### A. Acceso y recepción: primer corte implementable

| Tabla | Datos esenciales | Integridad |
| --- | --- | --- |
| `profiles` | UUID de Auth, nombre y usuario opcional. | Identidad global sin contraseña ni rol; lectura de la fila propia. No concede acceso a talleres. |
| `businesses` | Nombre, giro, moneda y zona horaria por confirmar. | Aislamiento por negocio; alta comercial separada de la recepción. |
| `business_members` | Negocio, usuario de Auth, rol y estado activo. | Único por negocio/usuario. Alta y cambios de rol fuera del CRUD ordinario del operador. |
| `customers` | Nombre obligatorio; teléfono, domicilio, nota interna opcionales. | Nombre no vacío, homónimos permitidos; datos internos por defecto. |
| `vehicles` | Cliente asociado, descripción reconocible, marca/modelo/placa y nota opcionales. | Extensión de taller; foto mediante adjunto, no URL pública obligatoria. No afirmar propiedad. |
| `jobs` | Cliente, motivo, estado, diagnóstico separado, notas, fechas previstas/efectivas, versión. | Cliente del mismo negocio; motivo no vacío. Crear en Nuevo; demás transiciones por operación controlada. |
| `job_vehicle_details` | Trabajo, vehículo; datos particulares de la visita cuando correspondan. | Una fila por trabajo de taller; FKs compuestas. Recepción exige esta relación para el piloto, no para todos los giros futuros. |
| `job_events` | Trabajo, tipo de evento, antes/después, actor, fecha y motivo cuando aplique. | Historial append-only; creación/cambio y evento se confirman juntos. No almacenar secretos o payload completo por costumbre. |
| `operation_receipts` | Negocio, usuario, tipo, clave de idempotencia, hash de solicitud y resultado mínimo. | Unicidad por ámbito/clave; escritura solo mediante operación controlada. Resultado sin datos de otros negocios. |

Cada vehículo tiene un cliente asociado del mismo negocio; un cliente puede tener varios vehículos. El contacto operativo actual se mantiene separado del cliente y vehículo de cada trabajo histórico: no implica titularidad legal ni reasigna anteriores. Columnas, migración de antecedentes y orden de selección pertenecen al contrato de recepción.

### B. Catálogos, servicios y materiales

| Tabla | Datos esenciales | Integridad |
| --- | --- | --- |
| `service_templates` | Nombre, descripción, duración estimada, precio orientativo y condiciones de mano de obra opcionales. | Valores para futuras selecciones, no antecedentes ejecutados. |
| `job_services` | Trabajo, plantilla opcional, descripción particular, estimación y precio acordado; garantía preparada relacionada mediante `warranties`. | Copia editable; varias filas por trabajo. No mantener otra copia editable de garantía en esta fila. Cambios relevantes dejan evento/revisión. |
| `article_templates` | Nombre, tipo pieza/insumo/herramienta, referencia, marca y unidad. | No representa compra, stock o pieza instalada. |
| `stores` | Nombre, contacto, dirección y nota opcionales. | UI «Tiendas»; información comercial histórica copiada en adquisición. |
| `article_store_terms` | Artículo, tienda y condiciones predeterminadas de garantía. | No usar condiciones de una tienda para otra; sin inicio de vigencia. |
| `job_materials` | Trabajo, artículo opcional, descripción, cantidad, unidad, proporcionado por, situación, precio al cliente y modo de cobro. | Pendiente/conseguido/utilizado independientes de compra; modo incluido referencia al servicio del mismo trabajo y no agrega otro cargo. |
| `acquisitions` | Material opcional, artículo opcional, descripción, cantidad, tienda si conocida, fecha de compra, costo, serie/referencia y datos históricos de vendedor/emisor. | Un lote homogéneo o unidad identificable por fila; material puede tener varias adquisiciones. Herramienta sin trabajo permitida; costo desconocido no es cero. |
| `vehicle_readings` | Vehículo, trabajo/visita, valor, unidad y fecha de lectura. | Lectura histórica, no sobrescribir un kilometraje global. Sin lectura no evaluar una condición de uso. |

Cada adquisición agrupa solo unidades con misma fecha/procedencia/condiciones verificadas. Tickets con varias piezas pueden adjuntarse a cada adquisición correspondiente sin crear un módulo de compras. Las tiendas no se inventan para completar una adquisición sin información. La sustitución referencia material/adquisición anterior del mismo negocio y conserva ambos; comprobar ausencia de ciclos.

### C. Importes, garantías y seguimiento

| Tabla | Datos esenciales | Integridad |
| --- | --- | --- |
| `payment_entries` | Trabajo, importe positivo, dirección de efecto, tipo, fecha, método opcional, motivo y movimiento relacionado. | Append-only; dirección derivada/validada en servidor según tipo y original, no un signo libre elegido por la app. Propuesta pago/devolución/reversión. Corrección: reversión vinculada + nuevo importe, atómicas; no borrar original. Detalles/validación de netos en P-03. |
| `warranties` | Tipo mano de obra/pieza, servicio o adquisición, condiciones particulares, duración/unidad, datos de uso y procedencia. | Exactamente un origen: servicio para mano de obra, adquisición para pieza. Un registro agregado de condiciones por origen; varias revisiones posibles. |
| `warranty_reviews` | Garantía y trabajo original cuando aplique, problema, evidencia, estado operativo, resolución y motivo. | No alterar cobertura ni presuponer decisión de tienda. Intervención es otro trabajo vinculado a la revisión. |
| `followup_notes` | Trabajo, nota, próxima acción/fecha y actor. | Notas internas independientes de evento automático y de aviso. |

Propuesta de representación de garantía: condiciones `unspecified` / `recorded` / `explicit_none`; vacío no es ausencia. `recorded` no equivale a vigente: pueden faltar duración, fecha o reglas de uso. Mantener condiciones preparadas aunque el evento de inicio no exista. El evento de inicio se deriva de la fuente de entrega/compra del alcance, no de un campo editable independiente. Una corrección auditada de la fuente actualiza la lectura de inicio sin reiniciarla por reintento. No persistir un vencimiento calculado sin versión de regla y datos suficientes; P-02 sigue abierto.

El total acordado y saldo son derivados de servicios/materiales cobrables y movimientos netos. No mantener otro campo editable «pagado» o saldo. Un material incluido no suma dos veces; adquisiciones y costos internos no suman al precio del cliente. Sin importes acordados suficientes, total/saldo quedan sin determinar. Las funciones de precio, corrección y entrega mantienen antecedentes y la versión del agregado.

### D. Comunicaciones, archivos y automatizaciones

| Tabla | Datos esenciales | Integridad |
| --- | --- | --- |
| `message_templates` | Evento, texto, firma, versión y preferencias de tono acotadas. | Plantillas por negocio; no credenciales, código arbitrario o instrucciones para saltar permisos. |
| `messages` | Trabajo, destinatario seleccionado, contenido preparado, origen manual/evento y adjuntos públicos expresamente seleccionados. | Snapshot independiente del catálogo. Origen automático único por evento; vista previa antes de compartir. |
| `message_attempts` | Mensaje, identificador de intención, fecha y resultado observable. | Reintento reutiliza intención; intención nueva crea fila. Apertura de WhatsApp no significa enviado/entregado/leído. |
| `attachments` | Negocio, destino, tipo, ruta privada generada, tamaño/tipo verificados y situación de carga. | FK tipada a vehículo, trabajo, adquisición o revisión; exactamente un destino. Adjuntar a mensajes mediante relación autorizada, no por exponer el bucket. |
| `message_attachments` | Mensaje y adjunto autorizado. | Ambos del mismo negocio y con vínculo autorizado al trabajo; selección explícita. No compartir un ticket/costo por defecto. |
| `business_settings` | Firma/preferencias, tipos de avisos habilitados y opciones futuras acotadas. | Separar ajustes funcionales de secretos y límites técnicos de ejecución. No reescribir snapshots. |
| `automation_tasks` | Negocio, evento/origen, tipo, clave deduplicable, estado, intentos, próximo intento y error mínimo. | Cola transaccional persistente; sin permitir a la app ejecutar arbitrariamente tareas o escribir éxitos. |
| `internal_notices` | Negocio, origen válido, regla/ciclo, texto mínimo, fechas, lectura y situación del origen. | Unicidad por condición/ciclo; lectura no resuelve origen. Sin push prometido. |

Las relaciones de avisos/tareas requieren referencias tipadas al origen (trabajo, material o revisión según regla); no conformarse con un `entity_type/entity_id` sin integridad. Los campos definitivos de ciclo/frecuencia se cierran en P-04 antes de migrar estas tablas. Uso de IA y enlaces públicos requieren contratos específicos posteriores; no habilitarlos por tener estas tablas.

## 5. Acceso, RLS y operaciones confiables

Roles funcionales: **propietario** y **operador**. El padre puede ser propietario del negocio piloto; no asumir una cuenta global de superadministrador dentro de la app.

| Recurso | Operador activo | Propietario activo | Anónimo |
| --- | --- | --- | --- |
| Clientes/vehículos/trabajos del negocio | Lectura y operaciones ordinarias autorizadas | Igual | Sin acceso |
| Catálogos y ajustes funcionales | Operaciones permitidas por la matriz de permisos | Administración funcional autorizada | Sin acceso |
| Pagos, entrega, condiciones e historial | Lectura; cambios mediante operación controlada con auditoría | Igual; correcciones especiales por delimitar | Sin acceso |
| Negocio, membresías y roles | Sin autoasignación o edición de acceso | Administración limitada mediante mecanismo dedicado por diseñar | Sin acceso |
| Eventos, recibos, tareas/resultados y avisos | Lectura autorizada; solo lectura/acción de aviso permitida | Igual | Sin acceso |
| Archivos privados | Acceso solo al destino autorizado | Igual | Sin acceso |

La membresía activa se comprueba con usuario de Auth y negocio real de la fila, no con metadatos editables por el usuario. RLS de lectura y de escritura (`USING` / `WITH CHECK`) más permisos de tablas/columnas deben impedir cambiar `business_id`, actor, claves de origen y estados protegidos. Una FK compuesta evita relaciones cruzadas que un simple filtro de UI no detecta.

**Ruta de lectura:** cliente autenticado con clave publicable y RLS; nunca clave secreta/de servicio dentro de Expo. **Ruta de cambio compuesto:** función de negocio transaccional con autorización explícita. Revocar escritura directa de filas/campos protegidos y ejecución pública/anónima de funciones. El tipo de función no se elige indiscriminadamente:

- Preferir `security invoker` donde los permisos permitan el contrato.
- Cuando la app no tiene escritura directa y la función debe realizarla, una función `security definer` mínima requiere validación de usuario/membresía/origen, `search_path` fijo, nombres cualificados, permisos mínimos y pruebas de acceso directo. No confiar en RLS como si siguiera aplicándose automáticamente al dueño privilegiado.
- No exponer utilidades administrativas, helpers de roles o tareas de mantenimiento como RPC pública. No permitir que el cliente elija otro actor.
- Lecturas/vistas respetan RLS y sus grants; un administrador o service role puede saltar protecciones y no sirve como identidad para acreditar aislamiento.

La recuperación de acceso, persistencia segura de sesión en Android y altas del piloto se detallan antes de conectar cuentas. Los enlaces futuros necesitan token limitado, caducidad/revocación y proyección de campos autorizados; no una policy anónima sobre tablas internas.

## 6. Contratos de operaciones propuestas

Identificadores orientativos; no endpoints o funciones existentes.

| Operación | Entrada relevante | Efecto y recuperación |
| --- | --- | --- |
| `receive_job` | Negocio autorizado, cliente/vehículo existente o datos nuevos, motivo, clave estable de operación. | En una transacción crea/vincula cliente, vehículo, trabajo, extensión, evento y recibo. Sin servicios/pago requeridos; devuelve IDs y versión. Foto se recupera aparte. |
| `update_job_details` | Trabajo, cambios permitidos, versión esperada y clave de operación. | Validar referencias y campos; actualizar versión + evento. Conflicto conserva captura del cliente. No cambiar estados/entrega mediante esta operación. |
| `change_job_state` | Trabajo, estado destino, versión, motivo y clave. | Validar matriz propietaria, escribir cambio + evento + tarea deduplicable cuando corresponda. Sin envíos externos dentro de la transacción. |
| `record_payment` / `correct_payment` | Trabajo, importes validados, referencia original cuando aplique, motivo y clave. | Movimiento(s) y auditoría atómicos; mismo reintento no duplica pago. Contrato final sujeto a P-03. |
| `deliver_job` | Trabajo listo, fecha efectiva, versión, condiciones revisadas y clave. | Entrega y evento atómicos; coberturas leen ese origen. No crea pagos. Corrección de entrega errónea sigue P-01. |
| `prepare_message` | Trabajo/evento, plantilla/texto, selección autorizada y clave. | Persistir borrador, no envío. No exponer notas o tickets mediante captura automática del detalle. |

Para idempotencia: la app crea una clave para cada intención antes del envío y la conserva al reintentar. El servidor reclama un recibo único, compara hash de entrada y confirma el resultado en la misma transacción del dominio. Misma clave/payload devuelve el resultado autorizado; misma clave con payload diferente se rechaza. Dos solicitudes concurrentes se coordinan mediante unicidad/transacción. Una nueva recepción o pago intencional usa nueva clave. Retención de recibos debe cubrir la ventana de reintentos; no borrarlos por limpieza arbitraria.

Versionado y idempotencia resuelven problemas distintos: recibo evita repetir la misma intención, `expected_version` evita perder una edición posterior. La app conserva captura pendiente, pero el diseño de almacenamiento local seguro no promete sincronización offline.

## 7. Storage y automatización mínima

### Archivos

Bucket privado propuesto, sin nombre provisionado. Ruta generada desde negocio y adjunto autorizado; no nombres con teléfono, placa o cliente. La policy verifica membresía, destino y registro de adjunto, no solo el primer segmento de ruta. No sobrescribir otros objetos por `upsert` indiscriminado.

Metadatos y objeto no forman una única transacción de Postgres. Flujo: reservar adjunto pendiente → subir objeto → comprobar asociación/tipo/tamaño → confirmar carga. Ante fallo conservar identificación textual y reintentar ese adjunto. Lectura autorizada/URLs firmadas de duración limitada; una URL firmada no garantiza revocación instantánea antes de vencer. El mecanismo de enlace del cliente no entrega URLs privadas sin verificar token y selección.

Tipos, límites, miniaturas, tratamiento de metadatos de fotos, recuperación de archivos huérfanos y resguardo permanecen pendientes P-05/P-06. Cualquier limpieza destructiva necesita política y autorización; no se programa aquí.

### Automatizaciones

La transacción del estado guarda el evento y una tarea (patrón outbox). Un ejecutor de servidor reclama la tarea con bloqueo/lease, prepara el borrador sin IA por defecto y marca resultado; unicidad del evento protege de reintentos. Error en preparación no revierte Terminado.

Un proceso programado independiente de la app evalúa condiciones acordadas y persiste avisos. Debe revalidar pertenencia y vigencia del origen; también actualizar/retirar avisos que dejaron de aplicar. Reintentos acotados y fallos observables. El mecanismo concreto de programación/ejecutor y sus cuotas se decide en esa etapa, no se añade n8n por costumbre.

P-04 cierra identidad de ciclos, frecuencia, anticipación y zona horaria antes de activar reglas. No se crean horarios laborales ni recordatorios automáticos al cliente por vencimiento de garantías. La IA posterior se ejecuta en servidor con presupuesto y revisión; no se necesita para CRUD, cálculos o avisos por condición.

## 8. Verificación contra PostgreSQL

Preparar antecedentes mediante INSERT normales en las tablas, después de aplicar el contrato del recorrido. Las cuentas se gestionan mediante Supabase Auth; las membresías deben referenciar esas identidades. Un INSERT de dominio no crea una identidad ni un objeto de Storage.

La [verificación de BD](database-validation.md) define preparación, consultas administrativas, llamadas con sesión y casos de transacción/reintento. Registrar el resultado en el plan técnico, sin habilitar escrituras API para facilitar la preparación.

## 9. Requisitos de implementación por módulo

Cada módulo requiere campos, restricciones, operaciones y verificación de su contrato. La recepción exige identidad/sesión, negocio/zona horaria, preservación de captura y operaciones transaccionales. Los módulos de archivos, pagos, avisos y garantías agregan sus parámetros específicos.

Las cuestiones técnicas P-01 a P-07 se conservan en los [escenarios](acceptance-scenarios.md) y se gestionan desde el plan técnico. Una definición de arquitectura no acredita aplicación de SQL o seguridad en runtime.

## Referencias primarias

- [Supabase: Auth para React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native).
- [Supabase: RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [Supabase: funciones y privilegios](https://supabase.com/docs/guides/database/functions).
- [Supabase: control de acceso a Storage](https://supabase.com/docs/guides/storage/security/access-control).
- [Supabase: migraciones](https://supabase.com/docs/guides/local-development/database-migrations).
- [Supabase: seeds](https://supabase.com/docs/guides/local-development/seeding-your-database).
