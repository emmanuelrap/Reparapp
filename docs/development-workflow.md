# Flujo de desarrollo para personas e IA

**Propósito:** permitir que una IA continúe la programación desde contratos verificables, sin depender de recordar el chat.  
**Estado:** procedimiento documentado; no significa que exista código o entorno configurado.  
**Entrada de la IA:** [AGENTS.md](../AGENTS.md) y su skill local.

## 1. Fuente correcta para cada pregunta

| Pregunta | Fuente propietaria |
| --- | --- |
| ¿Qué hace/no hace el producto y qué reglas aplica? | [Alcance](product-scope.md). |
| ¿Cómo realiza una tarea el operador y cómo recupera un fallo? | [Flujos funcionales](functional-flows.md), FL correspondiente. |
| ¿Dónde encuentra esa tarea? | [Pantallas](mobile-navigation.md), M correspondiente. |
| ¿Cómo se registra propietario y personaliza por giro? | [Contrato de reparación](repair-business-contract.md). |
| ¿Cómo funciona acceso local y qué falta del SaaS/alta? | [Acceso y alta](access-and-onboarding.md), corte y gates. |
| ¿Qué planes se ofrecen y qué falta para suscripciones y varios locales? | [Planes y suscripciones](subscriptions-contract.md). |
| ¿Qué decisión técnica transversal se propone? | [Diseño Supabase](supabase-data-design.md). |
| ¿Qué columnas, payloads y permisos tiene el primer corte? | [Contrato del primer corte](first-slice-contract.md). |
| ¿Qué columnas, payloads y permisos tienen servicios/insumos? | [Contrato de servicios e insumos](job-items-contract.md). |
| ¿Cómo presupuestar, registrar autorización y exportar registros? | [Presupuestos y resumen](job-estimates-contract.md). |
| ¿Cómo generar documentos PDF y reportes por periodo? | [Documentos y reportes](customer-documents-contract.md). |
| ¿Cómo concede/revoca consulta privada al cliente? | [Seguimiento privado](customer-tracking-contract.md). |
| ¿Cómo se atienden avisos y recordatorios internos? | [Contrato de avisos](attention-inbox-contract.md). |
| ¿Qué falta para mensajes automáticos? | [Integración de mensajes](automatic-messaging-contract.md). |
| ¿Cómo se recibe, revisa y resuelve una reclamación? | [Contrato de reclamaciones](warranty-claims-contract.md). |
| ¿Qué columnas, movimientos y permisos tienen pagos/anticipos? | [Contrato de pagos](job-payments-contract.md). |
| ¿Cómo se preparan, guardan y protegen fotos/videos? | [Contrato de archivos](job-media-contract.md). |
| ¿Cómo se prepara y comparte un mensaje sin exponer datos internos? | [Contrato de comunicación](customer-communication-contract.md). |
| ¿Quién modifica contacto, firma y plantillas compartidas del taller? | [Contrato de ajustes](business-settings-contract.md). |
| ¿Qué implementar ahora y qué falta verificar? | [Plan y estado por etapas](implementation-plan.md). |
| ¿Dónde están los ejemplos dummy y qué simulan? | [Guía de fixtures](../fixtures/README.md) y JSON indicado allí. |
| ¿Cómo verificar el backend con registros persistidos? | [Verificación de BD](database-validation.md): INSERT de preparación y operaciones/sesiones contra el contrato real. |
| ¿Qué configuración requiere la futura conexión y cómo retomarla? | [Preparación de conexión](supabase-connection.md) y plantilla indicada allí. |
| ¿Qué SQL manual existe y cómo ejecutarlo sin vincular una cuenta? | [Guía SQL](../sql/README.md); alcance/evidencia en el plan y contrato técnico. |
| ¿Dónde ver el mapa visual y los diagramas de procesos? | [Guía visual](../sql/PROCESOS.md), índice de las fuentes anteriores, no otro contrato. |
| ¿Qué efectos acreditan el comportamiento? | [Escenarios](acceptance-scenarios.md) y pruebas de implementación cuando existan. |
| ¿Cómo ejecutar un cambio y entregarlo? | Este documento. |

El benchmark es referencia, no alcance. Los ejemplos ficticios no fijan precios, plazos o condiciones reales. Si las fuentes se contradicen, resolver la diferencia en su documento propietario antes de programar; no elegir la regla más cómoda.

### Especificación del producto y estado de desarrollo

Alcance, flujos, navegación, acceso y manual visual describen el funcionamiento del producto en lenguaje directo. No mezclar allí cronología, aprobaciones de desarrollo, cuentas sintéticas o avances. El plan técnico conserva componentes existentes, decisiones técnicas por resolver y evidencia. Una especificación profesional no demuestra por sí sola que una función esté implementada.

Para las siguientes verificaciones de backend, preparar registros mediante INSERT en la BD y ejecutar consultas/operaciones con sesiones reales. Los mocks existentes pueden conservar cobertura unitaria, pero no sustituyen esa verificación ni se presentan como conexión real.

## 2. Ciclo operativo por corte

```text
Elegir etapa y efecto
       ↓
Leer contratos pertinentes y comprobar estado real
       ↓
Cerrar pendientes del recorrido y delimitar cambios
       ↓
Preparar tipos, fixtures y pruebas del contrato
       ↓
Implementar una parte integrada
       ↓
Validar efectos, fallos, permisos y reintentos
       ↓
Revisar diff y documentación propietaria
       ↓
Registrar evidencia y siguiente acción
```

### Antes de escribir

1. Confirmar raíz real del proyecto, Git/rama si existen, WIP y archivos propios del cambio. No limpiar con reset/stash/overwrite ni iniciar Git por inferencia.
2. Leer la etapa actual del plan y su estado, no solo instrucciones históricas o memoria.
3. Definir objetivo, archivos previstos, exclusiones y efecto de cierre. Para recepción: demostrar relaciones correctas y un único resultado al reintentar; no «tener un formulario».
4. Revisar los pendientes P pertinentes. Cambios de arquitectura o comportamiento no delimitados requieren propuesta/revisión antes de ampliar el corte.

### Durante la implementación

- Mantener contrato común entre UI, mock y adaptador Supabase. La UI no decide seguridad o transacciones.
- Implementar pruebas junto al cambio: caso normal, datos opcionales ausentes, error, reintento y acceso cruzado cuando aplique.
- Generar migraciones versionadas y tipos desde la estructura real únicamente cuando la etapa y autorización vigentes incluyan esa implementación; no mantener silenciosamente tres esquemas distintos.
- No duplicar matrices/reglas comerciales dentro de prompts. Si es necesario codificarlas, vincularlas a su fuente y a pruebas.
- No introducir herramientas, capas genéricas o dependencias sin una necesidad del recorrido.

### Límites de ejecución

Se pueden preparar archivos locales y validarlos proporcionalmente dentro de la autorización vigente. **Antes de aplicar SQL, cambiar BD/RLS/Auth/Storage, iniciar servicios necesarios, publicar, contratar, enviar mensajes o tocar un entorno compartido, comprobar autorización y destino exactos.** La mera existencia de un archivo SQL no autoriza ejecutarlo. No resetear bases para demostrar un seed sin confirmar que sean desechables y estén autorizadas.

No ejecutar builds completos, suites largas o servidores por costumbre. Si el entorno falta, informar qué efecto queda sin comprobar. Nunca colocar secretos de servidor en Expo, pruebas, documentación, commits o evidencia.

## 3. Cómo pedir una unidad de trabajo a la IA

Usar esta plantilla en el chat o en la task; rellenarla con el corte real, sin inventar archivos ya existentes:

```text
Objetivo: implementar [etapa/corte] y acreditar [efecto].
Lee AGENTS.md y las fuentes pertinentes del flujo de desarrollo.
Contrato: [documento/sección]; flujos [FL]; pantallas [M]; escenarios [SC].
Ownership previsto: [archivos/módulos]. Preserva cambios ajenos.
Incluye: [trabajo acotado]. Excluye: [fuera del corte].
Entorno autorizado: [ninguno / destino exacto y operaciones autorizadas].
Pendientes conocidos: [P/gates del corte]. No los des por resueltos sin evidencia.
Entrega: cambios, efectos observados, pruebas ejecutadas/no ejecutadas y siguiente acción.
```

Para continuar una task, pedir «lee el estado verificable del plan y continúa el siguiente trabajo acotado», no «haz toda la app». Esta plantilla no exige delegar a otras tareas ni subagentes.

## 4. Estados y evidencia

Separar **documentado**, **implementado** y **verificado**. Registrar en el estado operativo del plan, no en memorias durables, rama/corte, pendientes y evidencia temporal.

Cada ejecución debe identificar revisión, entorno, identidad/negocio ficticio, datos y pasos, efecto esperado/observado y evidencia proporcional. No incluir tokens o datos reales. Cuando haya Git, la revisión puede ser commit/diff; antes de Git, identificar archivos y fecha de validación sin fabricar commits.

- Lint/compilación: comprobación técnica parcial.
- Mocks: comportamiento simulado de interfaz.
- Pruebas de API/BD con sesiones: persistencia, permisos y recuperación.
- Android: teclado, navegación, cámara y compartir.
- App cerrada + proceso: automatización persistida independiente de UI.

No declarar aprobado un SC de BD por un mock, ni comunicación enviada por abrir WhatsApp, ni etapa finalizada por generar documentación.

## 5. Actualización y relevo

1. Cambiar el contrato propietario si el comportamiento cambió; actualizar referencias y escenarios afectados.
2. Revisar enlaces, IDs y coherencia del diff. Conservar historial técnico en Git cuando exista, no replicarlo en múltiples documentos.
3. Registrar trabajo implementado/verificado y pendientes reales en el plan; mantener sin aprobar pruebas no ejecutadas.
4. Entregar al usuario conclusión, archivos y siguiente acción acotada.

Un relevo debe señalar corte, revisión, fuentes pertinentes, evidencia y bloqueo siguiente. Las memorias ayudan a recuperar orientación, pero código y contratos actuales deciden.
