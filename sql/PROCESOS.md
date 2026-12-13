# Manual de procesos · gestión de trabajos

> **Clientes, vehículos, trabajos y antecedentes en una sola aplicación.**
> Especificación del funcionamiento del producto y de sus procesos operativos.

**Plataforma:** React Native · Expo · React Native Paper · Supabase  
**Usuarios:** propietario y trabajadores · **Uso:** Android y administración desde navegador

| Operación | Datos y seguridad | Instalación |
| --- | --- | --- |
| [Acceso](#2-acceso-y-cuentas) · [Recepción](#3-recepción-de-un-trabajo) | [Relaciones](#5-modelo-de-datos-del-primer-recorrido) | [SQL](#4-instalación-de-la-base-de-datos) |

Este manual describe **cómo debe funcionar el sistema**. El estado de implementación y las verificaciones se registran únicamente en el [plan técnico](../docs/implementation-plan.md). Las reglas detalladas pertenecen a sus contratos enlazados.

**Presupuesto y respuesta del cliente:** Detalle → Presupuesto y autorización. **Resumen y copia privada:** Inicio → Resumen y copia de registros. [Recorrido y límites](../docs/job-estimates-contract.md), [SQL30](30_presupuestos_resumen_exportacion.sql). La respuesta no es firma digital; la exportación no es un backup restaurable.

## Contenido

1. [Operación general](#1-operación-general)
2. [Acceso y cuentas](#2-acceso-y-cuentas)
3. [Recepción de un trabajo](#3-recepción-de-un-trabajo)
4. [Instalación de la base de datos](#4-instalación-de-la-base-de-datos)
5. [Modelo de datos del primer recorrido](#5-modelo-de-datos-del-primer-recorrido)
6. [Catálogo de procesos](#6-catálogo-de-procesos)
7. [Garantías](#7-garantías)
8. [Comunicación y automatizaciones](#8-comunicación-y-automatizaciones)
9. [Mantenimiento de la documentación](#9-mantenimiento-de-la-documentación)

**Visualización:** abrir este archivo en una vista previa Markdown compatible con [Mermaid](https://mermaid.js.org/config/usage.html). Los diagramas permanecen editables como texto.

## 1. Operación general

```mermaid
flowchart TD
    A["Acceso del usuario"] --> B["Recepción: cliente, vehículo y motivo"]
    B --> C["Listado y detalle del trabajo"]
    C -. "Seguimiento del trabajo" .-> D["Servicios y materiales"]
    D --> E["Pagos y seguimiento"]
    E --> F["Terminación y mensaje revisado"]
    F --> G["Entrega efectiva"]
    G --> H["Garantía de mano de obra"]
    D --> I["Compra de pieza"]
    I --> J["Garantía de tienda"]
    K["Postgres y Supabase Auth"] -. "Persistencia y acceso" .-> C
    classDef local fill:#dbeafe,stroke:#2563eb,color:#1e3a8a;
    classDef prepared fill:#ecfeff,stroke:#0891b2,color:#164e63;
    classDef future fill:#f1f5f9,stroke:#64748b,color:#0f172a;
    class A,B,C local;
    class K prepared;
    class D,E,F,G,H,I,J future;
```

El trabajo reúne sus servicios, materiales, pagos, seguimiento y comunicaciones. **Terminado, entregado, pagado y notificado son hechos diferentes.** La secuencia muestra el recorrido habitual; las transiciones permitidas se definen en el [alcance funcional](../docs/product-scope.md).

## 2. Acceso y cuentas

**Objetivo:** identificar a la persona y delimitar sus talleres y acciones autorizadas.

```mermaid
flowchart TD
    A["Bienvenida"] --> B["Correo y contraseña con Supabase Auth"]
    B --> C{"¿Identidad y acceso válidos?"}
    C -- "No" --> D["Mostrar error; permanecer en login"]
    C -- "Sí" --> E{"Talleres con acceso activo"}
    E -- "Ninguno" --> D
    E -- "Uno" --> F["Entrar directamente a Trabajos"]
    E -- "Varios" --> G["Seleccionar un taller autorizado"]
    G --> F
    F --> H["Cerrar sesión"]
    H --> A
```

| Elemento | Funcionamiento |
| --- | --- |
| Propietario | Opera y administra el taller según su membresía; alta inicial mediante administración |
| Trabajador | Accede con credenciales personales y permisos de operador |
| Un taller autorizado | Entra directamente, sin selector |
| Varios talleres autorizados | Selecciona entre sus accesos, sin cambiar de identidad |
| Perfil | Nombre y usuario opcional; no guarda credenciales ni concede un rol |
| Invitación (extensión) | El propietario envía una URL; el invitado crea su cuenta o utiliza la existente |
| Límite del plan (extensión) | Se comprueba en servidor; no se aplica en el acceso inicial |
| Cierre de sesión | Retira el acceso a pantallas privadas sin borrar antecedentes |

**Fuente:** [Acceso y cuentas](../docs/access-and-onboarding.md). La pertenencia se verifica en servidor; un filtro de interfaz no concede permisos.

## 3. Recepción de un trabajo

**Entrada mínima:** cliente, vehículo reconocible y motivo de ingreso. No exige diagnóstico, anticipo o servicio seleccionado.

```mermaid
flowchart TD
    A["Trabajos"] --> B["Nuevo trabajo"]
    B --> C{"Cliente"}
    C -- "Guardado" --> D["Buscar y seleccionar ficha"]
    C -- "Nuevo" --> E["Capturar nombre y datos opcionales"]
    D --> F{"Vehículo"}
    E --> F
    F -- "Guardado" --> G["Seleccionar vehículo reconocible"]
    F -- "Nuevo" --> H["Capturar descripción y datos opcionales"]
    G --> I["Motivo de ingreso y detalles opcionales"]
    H --> I
    I --> J["Solicitar recepción transaccional"]
    J --> K{"Resultado"}
    K -- "Inválido o fallo" --> L["Conservar captura y mostrar el problema"]
    L --> I
    K -- "Confirmado" --> M["Detalle: estado Nuevo y evento de recepción"]
    M --> N["Volver al listado y buscar el trabajo"]
```

| Paso | Registro o resultado |
| --- | --- |
| Seleccionar cliente | Usa una ficha existente o crea una nueva con nombre y datos opcionales |
| Identificar vehículo | Usa su ficha o registra una descripción; la foto mejora el reconocimiento |
| Capturar motivo | Conserva el problema reportado separado del diagnóstico |
| Registrar recepción | Confirma las relaciones, trabajo e historial de forma consistente |
| Consultar | Abre detalle y permite encontrar el trabajo desde el listado |
| Recuperar un fallo | Conserva captura y reutiliza la misma intención de guardado para evitar duplicados |

La foto tiene recuperación independiente: un fallo de carga no debe perder un trabajo confirmado. La base inicial de recepción conserva la identificación textual; los adjuntos corresponden al módulo de archivos.

**Fuentes:** [FL-01](../docs/functional-flows.md#fl-01-recibir-un-trabajo), [contrato de recepción](../docs/first-slice-contract.md).

## 4. Instalación de la base de datos

**Responsable:** administrador del proyecto. La instalación se realiza con los archivos SQL entregados, desde su panel Supabase.

**Instalación sencilla:** ejecutar [00_base_unificada.sql](00_base_unificada.sql) completo en un proyecto de desarrollo sin esta estructura previa. Crea recepción y perfiles sin configurar RLS, con acceso API cerrado. Solo permite administración desde el panel hasta aplicar seguridad. Es alternativa a 01 + 02: no ejecutar ambas vías. El diagrama siguiente describe la alternativa con RLS; los pasos y límites de las dos vías están en la [guía SQL](README.md).

```mermaid
flowchart TD
    A["Leer guía SQL y confirmar destino de desarrollo"] --> B["Usuario ejecuta 01 completo, solo si no está instalado"]
    B --> C["BEGIN y comprobaciones previas"]
    C --> D{"¿Requisitos válidos y nombres libres?"}
    D -- "No" --> E["Error: detenerse y revisar; no reemplazar objetos"]
    D -- "Sí" --> F["Crear ocho tablas, restricciones e índices"]
    F --> G["Preparar RLS y lectura por membresía"]
    G --> H{"¿Comprobaciones de catálogo correctas?"}
    H -- "No" --> I["Abortar instalación; no confirmar cambios"]
    H -- "Sí" --> J["COMMIT"]
    J --> K["Consulta final: ocho filas de diagnóstico"]
    K --> P["Ejecutar 02 completo: perfil con RLS propia"]
    P --> Q["Diagnóstico 02: una fila"]
    Q --> L["Después: alta Auth, perfil y membresía; RPC, pruebas y conexión"]
```

| Archivo o documento | Responsabilidad |
| --- | --- |
| [00_base_unificada.sql](00_base_unificada.sql) | Alternativa unificada administrativa, sin configuración RLS ni acceso API; no se combina con 01 + 02 |
| [01_base_acceso_recepcion.sql](01_base_acceso_recepcion.sql) | Estructura inicial, restricciones y acceso de lectura |
| [02_perfiles_acceso.sql](02_perfiles_acceso.sql) | Perfil personal vinculado a Auth; lectura exclusiva de su propia fila |
| [Guía SQL](README.md) | Orden de ejecución, comprobaciones y recuperación |
| [Contrato técnico](../docs/first-slice-contract.md) | Tablas, operaciones transaccionales y permisos requeridos |
| [Validación en base de datos](../docs/database-validation.md) | Inserciones persistidas y comprobaciones mediante consultas/sesiones |
| [Conexión](../docs/supabase-connection.md) | Configuración de la integración |

**Alcance del archivo 01:** no contiene login, registro de cuentas ni RPC de escritura. Para completar el recorrido, la entrega debe incluir esas operaciones y el adaptador de la app. El inventario real de archivos y componentes está en el plan técnico; ejecutar únicamente el archivo 01 no equivale a completar la aplicación.

## 5. Modelo de datos del primer recorrido

Ocho tablas del recorrido de recepción (archivo 01), un perfil personal (archivo 02) y referencia a `auth.users`, administrada por Supabase. El diagrama resume las relaciones; no reemplaza los diccionarios completos.

```mermaid
erDiagram
    AUTH_USERS ||--o{ business_members : "identidad"
    AUTH_USERS ||--o| profiles : "perfil personal"
    businesses ||--o{ business_members : "accesos"
    businesses ||--o{ customers : "clientes"
    businesses ||--o{ vehicles : "vehiculos"
    businesses ||--o{ jobs : "trabajos"
    businesses ||--o{ job_vehicle_details : "extension"
    businesses ||--o{ job_events : "historial"
    businesses ||--o{ operation_receipts : "recibos privados"
    customers ||--o{ jobs : "cliente del trabajo"
    jobs ||--o| job_vehicle_details : "vinculo de vehiculo"
    vehicles ||--o{ job_vehicle_details : "vehiculo atendido"
    jobs ||--o{ job_events : "eventos"

    AUTH_USERS {
        uuid id PK
    }
    profiles {
        uuid id PK, FK
        text name
        text username
    }
    businesses {
        uuid id PK
        text name
        text timezone
    }
    business_members {
        uuid id PK
        uuid business_id FK
        uuid user_id FK
        text role
        boolean is_active
    }
    customers {
        uuid id PK
        uuid business_id FK
        text name
    }
    vehicles {
        uuid id PK
        uuid business_id FK
        text description
    }
    jobs {
        uuid id PK
        uuid business_id FK
        uuid customer_id FK
        text intake_reason
        text status
        integer version
    }
    job_vehicle_details {
        uuid job_id PK, FK
        uuid business_id FK
        uuid vehicle_id FK
    }
    job_events {
        uuid id PK
        uuid business_id FK
        uuid job_id FK
        text event_type
        integer job_version
    }
    operation_receipts {
        uuid id PK
        uuid business_id FK
        uuid actor_user_id FK
        uuid operation_key
    }
```

- `profiles` describe a la persona; `business_members` vincula su identidad Auth con un taller y define allí su rol. Un cliente no es un usuario de acceso.
- Las referencias de dominio incluyen `business_id` para impedir vínculos entre talleres.
- `job_vehicle_details` mantiene los datos específicos del vehículo separados del núcleo del trabajo.
- El DDL permite cero o una extensión; la operación de recepción del taller exige crear una junto con el trabajo.
- `operation_receipts` pertenece a `private` y registra intenciones de operaciones; no tiene FK directa a `jobs`.
- Se omiten algunas columnas y relaciones de auditoría en esta vista. Organización contratante, sucursales y suscripción requieren su contrato comercial específico.

**Fuentes:** [diccionario de recepción](../docs/first-slice-contract.md#2-diccionario-físico), [perfil y acceso](../docs/access-and-onboarding.md#8-perfil-de-usuario-contrato-físico-inicial).

## 6. Catálogo de procesos

| ID | Proceso | Resultado operativo | Referencia |
| --- | --- | --- | --- |
| FL-01 | Recepción | Trabajo identificado por cliente, vehículo y motivo | [Recepción](../docs/functional-flows.md#fl-01-recibir-un-trabajo) |
| FL-02 | Servicios | Conceptos del trabajo separados de sus plantillas | [Servicios](../docs/functional-flows.md#fl-02-añadir-o-modificar-servicios) |
| FL-03 | Materiales y compras | Pieza, tienda, adquisición y comprobante identificados | [Materiales](../docs/functional-flows.md#fl-03-registrar-materiales-compras-y-tiendas) |
| FL-04 | Pagos | Movimientos trazables y saldo calculado | [Pagos](../docs/functional-flows.md#fl-04-registrar-pagos-y-revisar-saldo) |
| FL-05 | Seguimiento | Estado, motivo y antecedentes conservados | [Seguimiento](../docs/functional-flows.md#fl-05-actualizar-avance-detención-o-cancelación) |
| FL-06 | Mensajes | Contenido revisado antes de compartir | [Mensajes](../docs/functional-flows.md#fl-06-preparar-mensaje-al-cliente) |
| FL-07 | Entrega y garantías | Entrega efectiva y fechas de cobertura independientes | [Entrega](../docs/functional-flows.md#fl-07-entregar-y-consultar-garantías) |
| FL-08 | Regreso por garantía | Revisión vinculada al antecedente | [Revisiones](../docs/functional-flows.md#fl-08-atender-un-regreso-por-garantía) |
| FL-09 | Avisos internos | Pendientes persistidos y atendibles | [Avisos](../docs/functional-flows.md#fl-09-consultar-y-atender-avisos-internos) |
| FL-10 | Catálogos y ajustes | Valores reutilizables sin reescribir antecedentes | [Catálogos](../docs/functional-flows.md#fl-10-mantener-catálogos-y-ajustes) |
| FL-11 | Asistencia de texto | Sugerencia revisable antes de confirmar campos | [IA](../docs/functional-flows.md#fl-11-organizar-texto-con-ia-opcional) |
| FL-12 | Resguardo | Datos y archivos recuperables con sus vínculos | [Resguardo](../docs/functional-flows.md#fl-12-resguardar-y-recuperar-antecedentes) |

## 7. Garantías

```mermaid
flowchart LR
    A["Entrega efectiva del vehículo"] --> B["Inicio de garantía de mano de obra"]
    C["Compra de una pieza en tienda"] --> D["Inicio de garantía de esa adquisición"]
    B --> E["Consultar condiciones y revisar el reclamo"]
    D --> E
    E --> F["Resolución del operador y antecedentes"]
```

| Tipo | Fecha de inicio | Condiciones |
| --- | --- | --- |
| Mano de obra | Entrega efectiva del vehículo | Definidas por el taller para cada servicio; editables sobre la plantilla |
| Pieza o componente | Fecha de compra | Condiciones de la tienda y de la adquisición concreta |

No iniciar cobertura de mano de obra al marcar Terminado. No trasladar a la entrega la garantía de tienda. Si faltan fecha, duración o condiciones, el sistema conserva la información disponible y no inventa vigencia. Un regreso conserva el antecedente y registra la revisión; no supone gratuidad o aceptación del reclamo.

**Fuentes:** FL-03, FL-07 y FL-08 del [manual de flujos](../docs/functional-flows.md).

## 8. Comunicación y automatizaciones

```mermaid
flowchart LR
    A["Acción del operador o evento autorizado"] --> B["Preparar borrador"]
    B --> C["Texto manual o plantilla; IA opcional"]
    C --> D["Revisar destinatario y contenido"]
    D --> E["Compartir o cancelar"]
    E --> F["Registrar solo el resultado observable"]
```

- El operador puede preparar un mensaje desde cualquier estado del trabajo.
- El contenido parte de texto propio o plantilla; IA es asistencia opcional de redacción.
- El operador selecciona expresamente imágenes y datos compartidos; no se incluyen notas o comprobantes internos automáticamente.
- Abrir WhatsApp no acredita envío, entrega o lectura.
- Los avisos internos se persisten por su regla y origen; leerlos no resuelve el trabajo.
- La ejecución en segundo plano debe ser independiente de que la app permanezca abierta.

**Fuentes:** FL-06/FL-09, [alcance](../docs/product-scope.md) y [contrato de automatizaciones](../docs/supabase-data-design.md).

## 9. Mantenimiento de la documentación

| Documento | Contenido |
| --- | --- |
| Este manual | Mapa de procesos, diagramas y navegación de lectura |
| Alcance y flujos | Reglas y operación del negocio |
| Contratos técnicos | Campos, transacciones, permisos y errores |
| Guía SQL | Instalación y recuperación |
| Validación de BD | Preparación de registros mediante INSERT y comprobaciones reales |
| Plan técnico | Componentes existentes, faltantes y evidencia ejecutada |

Al cambiar un proceso, actualizar primero su fuente y después el diagrama. Conservar sus IDs y referencias; no copiar reglas completas en varios lugares. Los valores comerciales se configuran con las condiciones del taller o tienda, no con importes o plazos arbitrarios.

**Formato de cada proceso:** objetivo · actor · entrada · pasos · resultado · errores/recuperación · contrato y verificación.
