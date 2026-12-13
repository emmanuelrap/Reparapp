# Servicios e insumos del trabajo

Contrato del recorrido detalle → agregar concepto → consultar importes. Reglas de producto: [alcance](product-scope.md), secciones 4 y 5. Evidencia y pendientes: [plan](implementation-plan.md).

## Recorrido

1. Abrir un trabajo recibido. Servicios e insumos son secciones independientes del motivo de ingreso.
2. Agregar servicio libre o elegir una plantilla. Copiar nombre, descripción, precio de mano de obra y condiciones de garantía; editar la copia sin alterar la plantilla. Al agregar un servicio libre, «Guardar también en catálogo» empieza marcado para el propietario, que puede desmarcarlo antes de guardar. Una plantilla elegida no se duplica; los operadores usan el catálogo sin crearlo. La preferencia ya guardada en un borrador se conserva.
3. Agregar insumo con nombre, cantidad, unidad, origen (taller/cliente), estado (pendiente/conseguido/utilizado), costo interno, precio unitario al cliente y notas. Tienda y fecha de compra se conservan como datos de esa adquisición, no como identidad legal del proveedor. Fichas reutilizables de tiendas/refacciones se administran en sus catálogos; comprobantes pertenecen al recorrido de archivos.
4. Condiciones opcionales: meses, cobertura y exclusiones. Mano de obra inicia en entrega efectiva, todavía no implementada; componente inicia en fecha de compra, nunca en entrega. Vacío significa pendiente, no «sin garantía». No calcular vencimientos ni enviar avisos en esta unidad.
5. Guardar una línea por intención. Ante fallo conservar el payload congelado por persona/taller/trabajo y reintentar sin duplicar. No sustituirlo por datos editados después de un resultado incierto.
6. Consultar subtotal de mano de obra, subtotal de insumos y total registrado. Precio desconocido es NULL; cero es importe explícito. Mostrar cantidad de líneas sin precio. Estos importes no son presupuesto aceptado, factura, pagos ni saldo.

## Presentación progresiva

La captura y edición operativa muestran nombre y precio; no solicitan la descripción extensa del servicio. Las descripciones copiadas o recuperadas del borrador siguen formando parte del snapshot y del payload, sin borrarse al ocultar campos. La administración de esa explicación corresponde a Catálogo de servicios. Notas, compra de insumos y garantía se muestran bajo acciones opcionales. Los resúmenes de líneas conservan descripción y condiciones consultables en «Más información».

Antes de escribir un borrador con intención, comprobar que negocio y trabajo corresponden a su clave local. En edición, comprobar también ID de concepto y versión inicial. Una intención de otro alcance se rechaza sin reemplazar la captura existente; la lectura mantiene sus propias validaciones. Esto protege almacenamiento local, no concede permisos remotos.

En la captura de alta de conceptos, una cadena vacía almacenada no equivale a ausencia. La lectura, la sustitución y las operaciones condicionales validan la captura existente y rechazan datos inválidos o de otro alcance sin reemplazarlos ni eliminarlos. La captura entrante también se valida antes de guardarla.
Al comparar una intención pendiente se normaliza la solicitud entrante y la almacenada, para que el orden de sus propiedades no impida reintentar la misma operación.

## Datos y API

- `service_templates`: UUID, business_id, nombre/descripción/precio y condiciones predeterminadas, created_by/created_at. Creación y mantenimiento explícitos del propietario; snapshots independientes en trabajo.
- `job_items`: UUID, business_id/job_id, kind service/material, service_template_id opcional, nombre/descripción, quantity_milli, unit, unit_price_cents nullable, purchase_cost_cents nullable (unitario), supplied_by workshop/customer, material_status pending/acquired/used, store_name, purchased_on, warranty_months/coverage/exclusions nullable, created_by/created_at. Service quantity_milli=1000 y unit=servicio; sin campos de compra/pieza. FK compuestas preservan pertenencia.
- `private.job_item_receipts`: PK compuesta business_id/actor_user_id/operation_key, hash canónico y resultado. Sin grants API.
- `add_job_item(p_request jsonb)`: autentica JWT firmado, perfil y membresía; valida campos/tipos/límites; reserva recibo; verifica replay antes de estado; bloquea trabajo y revalida membresía; rechaza delivered/cancelled; crea plantilla opcional y línea, incrementa versión y agrega evento `job_details_updated` con `action=item_added`; finaliza recibo en la misma transacción. Reusar clave con datos diferentes devuelve IDEMPOTENCY_CONFLICT.
- Rol interno separado NOLOGIN/NOSUPERUSER/NOBYPASSRLS, sin ownership de tablas ni permisos Auth; helper privado de identidad del SQL06. RLS para lecturas autenticadas y operación interna; cliente sin escritura directa. SQL08 incremental no reemplaza SQL00–07.

Límites técnicos: nombre200, descripción/notas2000, unidad40, tienda200, cobertura/exclusiones2000; cantidad hasta1000 con tres decimales; precio/costo unitario hasta1,000,000 MXN con dos decimales; garantía0–120meses. Límite500 líneas por trabajo,500 plantillas por taller y600 eventos consultables por trabajo, explícito antes de excederse; no truncar totales. Importes en centavos enteros; línea = redondeo de cantidad × precio unitario a centavo (mitad hacia arriba). Costo interno nunca entra al total al cliente. Sin impuestos, descuentos ni cobros automáticos.

## Verificación

- Varias líneas en una recepción, motivo intacto; plantilla y copia independientes; precios vacíos vs cero; cantidades fraccionarias y redondeo.
- Reintento tras respuesta perdida conserva ID y una única versión/evento; misma clave cambiada rechazada; falla revierte plantilla/línea/recibo.
- Sin perfil, membresía inactiva, otro taller, plantilla ajena, trabajo entregado/cancelado y escritura directa rechazados. Operador no crea plantillas.
- Restauración pendiente aislada por persona/taller/trabajo; fallo de almacenamiento impide enviar; confirmado permite limpiar. Verificar navegador/Android y JWT/PostgREST real por separado de PostgreSQL local.

## Relaciones

```mermaid
erDiagram
    businesses ||--o{ service_templates : organiza
    jobs ||--o{ job_items : contiene
    service_templates o|--o{ job_items : origen_opcional
    jobs ||--o{ job_events : registra
```

Referencias de implementación: [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [RPC](https://supabase.com/docs/reference/javascript/rpc) y [SECURITY DEFINER](https://www.postgresql.org/docs/current/sql-createfunction.html). La RPC utiliza propietario limitado y search_path vacío; no es propiedad del rol de administración ni de las tablas.

## Estado de ejecución del servicio

`job_items.service_status`: servicio tiene `requested` o `performed`; material tiene NULL. SQL09 conserva servicios previos de08 como performed y mantiene sus recibos. `add_job_item` conserva firma/payload: servicios añadidos desde el detalle son realizados; el cliente no asigna el estado de ejecución. Recepción crea solicitados mediante su [contrato atómico](first-slice-contract.md#8-servicios-solicitados-en-recepción).

El detalle separa solicitudes y servicios realizados. Los importes registrados incluyen ambos grupos, con aviso de que no acreditan ejecución ni aceptación. No sumar dos veces un mismo servicio para simular un cambio de estado. La transición requested→performed y edición de servicios utilizan la operación propia de SQL10 descrita debajo; no insertar otra línea para representar su ejecución.

## Editar y realizar un servicio

Desde el detalle, elegir **Editar** en un servicio registrado. Modificar nombre y precio; nota y condiciones de garantía bajo acciones opcionales. **Cambiar por uno del catálogo** abre las opciones del taller y pide confirmar antes de copiar nombre, descripción, precio y garantía sobre el borrador. Conserva nota, ID y estado de ejecución; permite ajustar los valores copiados antes de guardar. **Dejar como personalizado** quita únicamente el vínculo, conservando esos valores. Elegir o desvincular no guarda por sí solo ni modifica el catálogo; descartar la edición conserva el registro anterior. La descripción se conserva sin edición en el flujo operativo. **Guardar cambios** conserva el estado; **Guardar y marcar realizado** pide confirmación y cambia requested→performed sobre el mismo UUID. No modifica la plantilla, los insumos ni el estado general del trabajo. Un realizado no vuelve a solicitado; corregir esa declaración requiere otro recorrido con motivo, no borrar el historial.

### `edit_job_service(p_request jsonb)`

| Campo | Contrato |
| --- | --- |
| business_id, job_id, item_id, operation_key | UUID, identidad/alcance de la intención |
| expected_item_version | entero1–2147483646; versión de la línea leída |
| service_status | requested/performed; no transición inversa |
| name, description, note | nombre obligatorio200; opcionales2000 |
| service_template_id (SQL15) | UUID de plantilla del mismo taller o NULL para desvincular; ausente conserva vínculo anterior |
| unit_price_cents | entero nullable0–100000000; desconocido ≠0 |
| warranty_months, warranty_coverage, warranty_exclusions | nullable; mismos límites que creación |

Snapshot completo de campos editables, no un patch ambiguo. Rechazar campos desconocidos; kind, cantidades, creador y tenant de la línea son inmutables. SQL15 permite cambiar únicamente la referencia de catálogo; la copia permanece independiente de su plantilla. `job_items.item_version` empieza en1 también para líneas anteriores.

1. Autorizar perfil y membresía actual; normalizar y reservar recibo privado por actor/taller/clave.
2. Replay confirmado precede estado/versiones; clave con otros datos produce conflicto.
3. Bloquear trabajo, revalidar membresía y bloquear servicio del mismo taller/trabajo. No modificar entregado/cancelado ni materiales. Si se indica una plantilla, comprobar su pertenencia al taller; una referencia ajena/inexistente revierte la intención.
4. Comparar versión de la línea: VERSION_CONFLICT no escribe ni conserva reserva. No bloquear por versiones de otros servicios independientes; el bloqueo del trabajo serializa su historial.
5. Si hay cambios, incrementar item_version y versión del trabajo; evento job_details_updated/actionservice_updated con snapshots before/after, actor y fecha de servidor. El cambio explícito de catálogo incluye su referencia anterior/nueva en el historial. Si datos idénticos, confirmar changedfalse sin evento/versiones adicionales. Hasta600 eventos antes de una nueva edición.
6. Finalizar recibo en la misma transacción. Falla de evento revierte edición, versiones y recibo. Resultado: item_id, job_id, job_version, item_version, service_status, changed; wrapper ok/replayed.

Rol editor limitado NOLOGIN/NOBYPASSRLS, sin acceso Auth ni ownership de tablas; UPDATE solo en columnas editables/auditoría. Cliente sin UPDATE directo, recibos sin acceso API. [SQL10](../sql/10_editar_realizar_servicios.sql) no reemplaza RPC00–09.

### Borrador y conflictos

Borrador de edición separado de alta de conceptos, por actor/taller/trabajo, con ID y versión originales. Congelar y persistir la intención antes del envío; respuesta incompleta o fallo de red conserva datos y clave. Limpiar únicamente la intención confirmada que siga vigente. Rechazo definitivo de validación/versión permite corregir, sin reintentar automáticamente. Ante versión nueva, **Usar datos actuales** pide confirmar que reemplazará los cambios locales; después revisar y editar. Descartar solo borra borrador y no está disponible para una respuesta incierta.

Historial muestra acción, fecha del taller e identificador del actor; nombres del equipo no se infieren con permisos de perfil propio. Realizar no equivale a entrega: aún no empieza garantía de mano de obra. Modo local explícito conserva su recepción anterior; editor disponible en recorrido Supabase, sin simular conexión real.

### Cambio de catálogo — compatibilidad SQL15

[SQL15](../sql/15_cambiar_servicio_catalogo.sql) amplía la misma RPC sin reemplazar registros ni recibos. Conserva hash, respuesta y replay de peticiones antiguas que omiten la referencia, incluso si ya estaban pendientes. Para cambios explícitos, congela la referencia con el snapshot y confirma su valor en la respuesta antes de limpiar el borrador. El rol editor obtiene solo SELECT protegido sobre plantillas y UPDATE de su referencia en la línea; no habilita escritura directa al cliente ni creación de plantillas al operador.

Verificar: libre→catálogo, catálogo→otro, desvincular conservando valores, nota/estado intactos, no-op, reintento antiguo/nuevo, versión vieja, plantilla ajena, propietario/operador y trabajo cerrado. Pruebas PostgreSQL desechable en `sql/tests/check_service_catalog_runtime.mjs`; no sustituyen Supabase/PostgREST real.

## Editar un insumo registrado

Detalle → **Editar insumo** → revisar datos → **Guardar cambios**. Conserva el mismo UUID y fecha/autor de creación; no crea otra línea ni sustituye el material por un servicio.

- Nombre, cantidad, unidad y precio al cliente al frente. Estado **Pendiente / Conseguido / Utilizado** y origen **Taller / Cliente** son manuales; se pueden corregir conservando antes/después, sin movimientos de inventario.
- Compra/detalles y garantía desplegables; nota mediante Agregar/Editar nota. Editar costo interno no lo suma al cliente. Cantidad/precio sí actualizan el total registrado y el saldo calculado, sin modificar abonos.
- Garantía de tienda conserva inicio en fecha de compra; ningún cambio genera entrega, calcula vencimiento o acepta una reclamación.
- Propietario y operador activo pueden editar dentro de su taller. Trabajo entregado/cancelado queda solo para consulta; un reintento confirmado conserva su resultado aunque el trabajo se cierre después.
- Borrador independiente de alta/servicios, aislado por persona/taller/trabajo. Persistir petición congelada antes de RPC; doble toque/red incierta reintentan exactamente la misma intención. Limpiar solo respuesta completa confirmada y vigente. Validación/versión rechazada permite corregir; **Usar datos actuales** reemplaza borrador solo con confirmación. No descartar una intención incierta.

### `edit_job_material(p_request jsonb)` — SQL16

| Campos | Reglas |
| --- | --- |
| business_id, job_id, item_id, operation_key | UUID del alcance y de la intención |
| expected_item_version | entero1–2147483646; versión de la línea leída |
| name, unit, quantity_milli | obligatorios;200/40caracteres y cantidad1–1000000 (milésimas) |
| description, note | nullable2000 |
| unit_price_cents, purchase_cost_cents | nullable0–100000000; precio/costo unitarios independientes |
| supplied_by, material_status | workshop/customer; pending/acquired/used |
| store_name, purchased_on | nullable200; fecha real AAAA-MM-DD o NULL, mismos límites que alta |
| warranty_months, warranty_coverage, warranty_exclusions | nullable0–120; textos nullable2000 |

Snapshot editable completo. No acepta kind, service_status, referencia de catálogo, creador ni timestamps. Perfil/membresía vigentes, bloqueo trabajo→línea y versión optimista. Cambio efectivo incrementa versión de línea/trabajo y evento `job_details_updated/action=material_updated` con before/after. No-op confirma sin evento ni versiones nuevas. Máximo600 eventos; error revierte línea, versiones y recibo.

Resultado `ok/replayed/data` con item_id, job_id, job_version, item_version, material_status, changed y `snapshot` de campos editables. Cliente verifica alcance, versiones, estado y snapshot antes de limpiar. Recibos privados por actor/taller/clave; misma clave con otros datos rechazada. Rol interno limitado sin Auth/ownership/escritura directa del cliente. [SQL16](../sql/16_editar_insumos.sql) es incremental sobre10, sin reemplazar RPC anteriores.

Verificar propietario/operador, fracciones/redondeo, NULL/0, estado/origen, compra/garantía, totales sin alterar pagos, servicio rechazado, versiones independientes, replay, acceso cruzado/revocado/anónimo, rollback y borrador tras reinicio. PostgreSQL desechable no acredita Supabase/PostgREST ni Android.

## Administración del catálogo de servicios

En un trabajo cerrado, un listado vacío de insumos indica que no se registraron; no invita a agregar o editar conceptos que el estado ya no permite. Una intención pendiente conserva únicamente el reintento exacto del recorrido existente.

Inicio/Trabajos → Catálogo de servicios. Lista con buscador local por nombre y filtros Activos/Archivados. Propietario crea, edita, archiva y reactiva; operador consulta. Nombre obligatorio; descripción, precio y condiciones de garantía opcionales. Precio vacío no equivale a cero. Archivar/reactivar pide confirmación; no se eliminan registros.

Cada trabajo conserva la copia tomada al elegir el servicio: editar o archivar la plantilla nunca modifica sus líneas, importes, pagos o garantías. Nuevas selecciones solo muestran servicios activos. Una línea ya vinculada a una plantilla archivada puede editarse conservando ese vínculo; cambiar a una plantilla archivada o usarla en una línea nueva se rechaza. Recepción con selección previa archivada conserva su captura y exige revisar la selección antes de una nueva intención. Reintentos confirmados siguen disponibles.

SQL17 agrega `is_archived`, `catalog_version`, `updated_at/updated_by` a `service_templates`. `read_service_catalog(p_request)` devuelve catálogo completo del taller autorizado (hasta500, incluidos archivados) y rol actual. `write_service_catalog(p_request)` acepta create/update/archive/restore, ID/versión para registros existentes y clave idempotente; create/update llevan snapshot completo de nombre, descripción, precio y garantía. Versionado optimista, recibos privados, auditoría independiente de trabajos y rol interno limitado sin Auth. Archivados quedan fuera del SELECT operativo mediante RLS; trigger protege nuevas referencias aun con un cliente antiguo. No reemplaza RPC previas ni elimina plantillas.

Borrador independiente por persona/taller; congelar y persistir intención antes de enviar. Una respuesta incierta bloquea modificaciones y conserva reintento exacto; confirmar snapshot antes de limpiar. Conflicto de versión habilita revisar datos actuales sin sobrescribir cambios ajenos. Descartar solo borra captura local y no está disponible durante una intención incierta. Actualización idéntica no incrementa versión ni historial. Límite500 incluye archivados; no es un inventario ni un plan comercial. [SQL17](../sql/17_catalogo_servicios.sql).

Una captura local vacía o inválida no se reemplaza ni se limpia automáticamente; las operaciones de lectura y modificación validan el mismo ámbito y contenido antes de actuar. La coordinación local no garantiza exclusión entre procesos independientes.

Al editar un servicio o insumo de un trabajo se aplica la misma protección a la captura y su intención; para servicios se mantienen compatibles las intenciones anteriores que no incluyen vínculo al catálogo. Si un conflicto deja una copia seleccionable solo en memoria, descartarla exige confirmación y cancelar la conserva.

## Catálogos de tiendas y refacciones

Inicio/Trabajos → **Tiendas** o **Refacciones**. Propietario crea, edita, archiva y reactiva; operador consulta y usa las fichas en sus trabajos. Búsqueda por nombre, Activos/Archivados y borrador independiente por persona/taller/tipo. Archivar requiere confirmación y no elimina datos.

Una captura local vacía o inválida se conserva sin sobrescribirla ni limpiarla; la validación de contenido y ámbito se aplica también a sus operaciones de modificación. La coordinación local no garantiza exclusión entre procesos independientes.

En los catálogos de servicios, tiendas y refacciones, una edición local en conflicto puede mostrarse como copia seleccionable que solo vive en la pantalla. Descartar esa copia requiere confirmación; cancelarla conserva su contenido y no modifica la otra captura ni los datos guardados.

| Ficha | Datos |
| --- | --- |
| Tienda | Nombre obligatorio; teléfono de contacto, domicilio y nota opcionales. Teléfono es texto de contacto, no un número validado para enviar WhatsApp. |
| Refacción | Nombre y unidad obligatorios; descripción, costo/precio unitarios, tienda predeterminada y garantía opcionales. |

**Agregar insumo → Elegir refacción del catálogo → confirmar copia.** Copiar nombre, descripción, unidad, costo, precio, tienda activa y condiciones de garantía. Se pueden ajustar para esa adquisición; conservar cantidad, origen, estado, nota y fecha de compra. Dentro de Compra y detalles, elegir una tienda reemplaza únicamente su nombre. Captura manual sigue disponible; no exige catálogo, compra ni existencias. Esta unidad no agrega selección de catálogo al editor de insumos ya registrados.

La ficha no inicia una garantía ni determina la compra: garantía de tienda inicia solo con la fecha de compra capturada. Tienda archivada puede seguir como referencia en una ficha existente; no se copia a una compra nueva y se informa antes de confirmar. Puede quitarse/cambiarse en la ficha. Nuevos vínculos a tiendas archivadas, ajenas o fichas de refacción se rechazan.

Al confirmar una selección, la ficha debe seguir activa y coincidir en ID, negocio, tipo y versión con el catálogo consultado actualmente. Si una relectura muestra cambio, archivo o ausencia, Copiar al borrador queda bloqueado con una explicación y se permite volver sin cambios para elegir otra ficha. No implica suscripción en tiempo real ni garantiza detectar cambios posteriores a la última consulta. La copia utiliza la entrada del catálogo actual, no una selección retenida obsoleta.

### Contrato técnico SQL18

- `supply_templates`: fichas discriminadas por `kind=store/material`, dentro del taller; `store_id` es referencia compuesta al mismo taller, solo para tienda predeterminada de una refacción. Campos tipados, checks por tipo, `catalog_version`, archivo reversible, autor/fechas. Hasta500 fichas de cada tipo, incluidos archivados.
- `read_supply_catalog({business_id})`: perfil/membresía vigentes; devuelve rol y ambas listas completas, máximo1000. No habilita SELECT directo para clientes. La selección de catálogo se consulta independientemente del trabajo y solo al abrirla; error/instalación pendiente no bloquea captura manual ni lecturas anteriores.
- `write_supply_catalog`: business_id, operation_key, kind, action create/update/archive/restore, template_id/expected_version. Crear/editar llevan snapshot completo: name, description, unit, unit_price_cents, purchase_cost_cents, store_id, phone, address, warranty_months/coverage/exclusions. No aceptar campos desconocidos. Campos no aplicables al tipo son NULL; precio/costo NULL difieren de cero.
- Perfil/membresía de propietario, versión optimista y bloqueo común por taller para archivo/selección de tienda. Clave idempotente por actor/taller; repetir devuelve snapshot originalmente confirmado, sin repetir evento. Reautorizar también reintentos. No-op no incrementa versión ni historial. Recibo, cambios y auditoría privados son atómicos; rollback ante fallo de cualquiera.
- Resultado ok/replayed/data.entry/changed. Adaptador confirma tipo, alcance, ID/versión, estado y snapshot antes de limpiar intención. Borrador congelado ante red/respuesta incierta; conflicto/validación explícita permite corregir. No descartar una intención incierta.
- Insumos guardan **copias**, no vínculos vivos a estas fichas. `add_job_item` y `edit_job_material` conservan sus payloads/hashes actuales: no reutilizar service_template_id para una refacción. Modificar/archivar catálogo no altera líneas, compra, garantía, pagos o trabajos previos. No se registra el ID de procedencia en una línea en esta unidad.

[SQL18](../sql/18_catalogos_tiendas_refacciones.sql) no sustituye SQL00–17, funciones previas ni Auth. Sin seed, eliminación, inventario, facturación ni automatización de mensajes. Verificación PostgreSQL desechable: `node sql/tests/check_supply_catalog_runtime.mjs`; Supabase/PostgREST y Android se acreditan por separado.

## Consulta de garantías y fechas

La atención del regreso por garantía utiliza un registro separado, conservando la copia original del concepto. Ver [contrato de reclamaciones](warranty-claims-contract.md); consultar fechas no resuelve cobertura.

Detalle → **Garantías → Consultar garantías del trabajo**. Filtros Todas / Mano de obra / Piezas e insumos; cada concepto conserva su propia duración y condiciones. Lista en páginas locales de10 para no saturar el detalle. **Ver condiciones** muestra cobertura/exclusiones y, para piezas, tienda, compra y cantidad. La cancelación del trabajo no decide la cobertura.

| Resultado | Interpretación |
| --- | --- |
| Garantía sin especificar | Sin duración ni condiciones; no demuestra ausencia de cobertura. |
| Duración pendiente / Inicio pendiente | Faltan meses, entrega efectiva o fecha de compra; no se inventa vencimiento. |
| Entrega por consultar | Seguimiento sin lectura confirmada; no se afirma que aún no se entregó. |
| Servicio sin realizar | Servicio todavía solicitado; no se calcula plazo por la entrega de otros conceptos. |
| 0 meses registrados | Valor explícito; no se calcula periodo positivo ni se interpreta como aprobación/rechazo. |
| Dentro del plazo / Vence hoy / Plazo vencido | Solo comparación temporal de las condiciones guardadas. |
| Revisar datos | Fecha futura/inválida, duración fuera del rango o fecha local no disponible. |

Regla de fechas propietaria: [alcance, condiciones y vigencia](product-scope.md#condiciones-y-vigencia). **Mano de obra:** entrega efectiva confirmada y servicio realizado. **Pieza:** fecha de compra, incluso si aún no se instaló o el vehículo no se entregó. Cobertura desconocida se indica sin inferirla; el operador y la tienda revisan aplicabilidad, límites de uso y comprobantes. Esta consulta no evalúa kilómetros ni resuelve reclamaciones.

Implementación de solo lectura: `domain/job-warranties.ts` deriva fechas desde los snapshots existentes de `job_items` y la entrega de `FollowupState`; no crea otra tabla, un recibo o un inicio persistido. No sustituye ninguna RPC/payload ni agrega SQL. Los días restantes comparan fechas ISO en UTC, después de obtener el día del taller con su zona horaria: no usar horas transcurridas o meses de30 días. Clampear el día una sola vez sobre el mes destino evita deriva acumulativa (31enero+2meses →31marzo). Las fechas se muestran dd/mm/aaaa.

`WarrantyPanel` reutiliza la lectura protegida actual de conceptos. No mostrar fechas con conceptos en recarga/error; Seguimiento invalida su dato entregado al padre durante recarga/fallo para no mantener una entrega antigua como lectura actual. Recalcular el día local cada minuto y al volver la app a primer plano, sin escrituras ni notificaciones. No afirmar vigencia garantizada basándose en el reloj del dispositivo; es una consulta informativa.

No incluye revisión/cierre de reclamaciones, intervención relacionada, recordatorios, vencimiento por uso o garantías de herramientas sin trabajo. Los servicios/insumos se siguen editando mediante sus recorridos versionados actuales; esta consulta no cambia el catálogo, pagos, historial ni fecha efectiva. Pruebas focales: `src/domain/job-warranties.test.ts` (meses, años bisiestos, límites, faltantes, inicio separado, frontera de día y copias inmutables).
