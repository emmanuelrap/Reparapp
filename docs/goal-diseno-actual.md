# Goal — cierre del diseño web actual

**Completado el 15 de octubre de 2026.** Estado confirmado por la herramienta Goal después de la [auditoría de cierre](../.atl/goal-diseno-web-20261015/coordinador/CIERRE.md). Sin límite artificial de tokens; el límite fue este alcance y sus criterios de salida. No es una alarma ni un seguimiento periódico. No equivale a D02–D07 íntegros ni a app lista para comercializar.

## Resultado que buscamos

Una app web de reparación y mantenimiento coherente, agradable y ágil para las funciones existentes: identidad clara, siguiente acción reconocible, lectura cómoda, campos esenciales primero y detalles opcionales progresivos. Mantener la dirección **A clara, Petróleo profesional** y el [sistema visual vigente](design-system.md).

Este Goal cierra **el trabajo web ejecutable delimitado**, no promete todas las combinaciones de negocio, accesibilidad con lector, resultado de servicios externos o producto listo para vender. D02–D07 conservan sus salvedades donde corresponda.

## Qué entra

1. Reconciliar una vez la evidencia vigente por las diez familias siguientes. No comenzar de cero ni repetir recorridos cerrados por una nota antigua.
2. Convertir solo huecos concretos y ejecutables en cortes: pantalla, control, estado, caso apto, efecto faltante y prueba de que no está cerrado.
3. Corregir defectos reproducidos y mejoras locales justificadas de acomodo, jerarquía, legibilidad, texto, estados visibles y navegación/foco. No cambiar reglas del negocio para que una pantalla parezca correcta.
4. Compartir componentes cuando exista repetición real y mismo contrato; reutilizar primero los existentes. No refactorizar por cantidad de líneas ni crear un formulario universal.
5. Verificar cambios con pruebas focales según riesgo y navegador real. Usar ancho CSS efectivo320, referencia768 y escritorio1280 cuando afecten ese cambio, sin repetir una batería completa por rutina.
6. Actualizar [pendientes](pendientes.md), [plan técnico](implementation-plan.md) y evidencia; marcar únicamente lo acreditado. Separar documento, prueba local, simulación y efecto real.

### Matriz finita de conciliación

Estas filas son áreas que reconciliar, **no diez rediseños nuevos**. La cola concreta se congela al cerrar esta conciliación; después solo se añaden regresiones directamente causadas por sus cambios o un nuevo alcance humano explícito.

| Familia existente | Fuente inicial de cobertura | Resultado que debe quedar registrado |
| --- | --- | --- |
| Tema, botones, campos, tarjetas, menú y diálogos | Sistema visual y cierres de componentes compartidos14/10 | Reutilización existente, divergencia concreta si la hay; sin otro kit. |
| Inicio, listado y detalle | Diseño13/10, tipografía14/10 y financieroSQL36 cerrado | No reabrir filtros, paginación, conteos o saldos ya acreditados; nombrar solo estado faltante. |
| Recepción, servicios e insumos | Formularios/editores y copia refacción/tienda15/10 | Capturas y reglas preservadas; legibilidad compacta aún no acreditada. |
| Presupuestos, pagos, diagnóstico y fecha | Errores reiterados y PF1/PE1/H1 cerrados | No repetir rechazos ni registrar dinero; separar variantes sin datos aptos. |
| Garantías, reclamaciones, intervenciones y reemplazos | r2 y cierres posteriores de evaluación/recuperación | Identificar rama restante exacta y fixture apta antes de probarla. |
| Archivos, fotos y documentos | Fotos/PDF y video web720 ya cerrados | No repetir ni usar un resultado incierto de compartir como éxito. |
| Mensajes, seguimiento, avisos y reportes | Borradores/avisos/reportes y consulta ya revisados | No adoptar capturas ajenas ni generar comunicaciones por estética. |
| Clientes, equipos y catálogos | Fichas/catálogos320 y proveedor real15/10 | Preservar cierres; no rehacer CRUD o selección comprobados. |
| Equipo, locales, ajustes y suscripción | Administración320 y consulta por rol existentes | No cambiar planes/accesos/configuración; cupo/vencimiento requieren caso apto. |
| Acceso y configuración inicial | Público local revisado; OwnerSetup real pendiente | Distinguir entrada de resultados tras proveedor; no fabricar cuenta sin negocio. |

## Cola concreta inicial

- [x] **G01 — Matriz conciliada una sola vez.** [Diez familias, evidencia y dependencias](../.atl/goal-diseno-web-20261015/coordinador/CONCILIACION.md). Cola congelada: L01 como único corte interno nuevo identificado; no aprobación global de las familias ni repetición de tests para conciliar documentos.
- [x] **L01 — Etiquetas del nuevo insumo.** [Corrección y navegador real320/768/1280 revisados](../.atl/goal-diseno-web-20261015/coordinador/L01-REVISION.md): labels breves, ayuda asociada, captura/foco/acciones conservados y descarte local. Una aserción obsoleta del verificador del mismo componente se actualizó al comportamiento vigente; no otro rediseño ni cambio productivo. Sin repetir validaciones ni selección del proveedor.
- [x] **G02 — L01 resuelto.** Único corte ejecutable resultante de G01. Las demás entradas conservan dependencias según conciliación; no se añade otro lote por una casilla global abierta.
- [x] **G03 — Entrega final auditada.** [Requisito por requisito, evidencia y dependencias](../.atl/goal-diseno-web-20261015/coordinador/CIERRE.md). Sin reapertura de casos cerrados no afectados ni cierre global de la app.

### Reentradas condicionadas, no órdenes de ejecución

| Pendiente | Entrada necesaria | Si falta |
| --- | --- | --- |
| Configurar mi negocio real | **Resuelto después del Goal:** [revisión15/10](../.atl/owner-setup-real-20261015/coordinador/RESULTADOS.md) con operador existente sin negocio propio | La restricción anterior a cuenta sin toda membresía era incorrecta; no hubo alta ni Goal reactivado. |
| Anuncios con lector real | **Cerrado después del Goal por decisión del usuario15/10:** [C2 y alcance real](../.atl/lector-real-20261015/RESULTADOS.md) | Primer anuncio confirmado, resto no verificado; retirado de la cola sin certificar con DOM/ARIA. No reabrir por rutina. |
| Intervención/reemplazo u otro estado visual no cubierto | Rama exacta y registro ficticio propio apto, sin operación sensible | No repetir r2/evaluación ni adoptar datos de terceros. |
| Selector externo y PNG | Cambio comprobable de capacidad respecto a intentos documentados | No reintentar periódicamente ni enviar mensajes. |
| Error original MutationObserver | Stack/origen/timing nuevos que permitan reproducirlo | No repetir ensayo cerrado ni inventar fix. |

La ausencia de entrada bloquea solo esa prueba. No se crean registros ni cambios remotos adicionales solo para llenar la matriz: consultar primero datos conservados y separar cualquier preparación fuera de los límites.

## Fuera de este Goal

- Nuevos módulos, acciones o flujos; sugerencias de [funcionalidades futuras](funcionalidades.md).
- Animaciones nuevas, modo oscuro, otra identidad visual, librerías/frameworks/fuentes o segundo sistema de componentes.
- SQL, estructura/reglas de BD, Auth, permisos, membresías, configuración del negocio, planes, precios comerciales o cuentas nuevas.
- Cobros reales o simulados, activaciones, notificaciones, correos, WhatsApp, enlaces públicos, publicaciones o despliegues.
- Guardados remotos, cierres/reaperturas, resoluciones y cambios de estado para preparar una prueba visual. Lecturas QA y capturas locales propias con descarte normal sí entran.
- Pruebas nativas/dispositivo, red real, contención PostgreSQL, entrega real de correo, proveedor de pagos, piloto comercial y cumplimiento legal. Permanecen en sus pendientes, no frenan el cierre web acotado.

## Coordinación

Proyecto único: `C:/Desarrollo/automatizacion`. No editar SRV del cwd ni iniciar Git por inferencia. Seguir [AGENTS](../AGENTS.md), [flujo y ownership](development-workflow.md) y sus límites; este archivo no los sustituye.

El coordinador conserva documentos canónicos, navegador, revisión de entregas y criterio de cierre. La task existente **Ejecutor — pulido de funcionalidades actuales** recibe un corte con ownership exclusivo, entrega, avisa y espera revisión. Sin tasks adicionales, alarmas ni encargos duplicados mientras trabaje. Proteger WIP con lectura actual y baseline/diff por rutas antes de escribir.

Usar cuentas QA existentes mediante acceso normal, sin imprimir credenciales ni capturar inputs poblados. Conservar pestaña del usuario, runtime y borradores ajenos. Restaurar viewport y descartar solo capturas propias. No limpiar registros históricos para «dejar bonito».

## Criterios de salida

- [x] G01: diez filas reconciliadas y cola finita en el informe enlazado, sin agregados genéricos usados para abrir rondas infinitas.
- [x] Cada corte interno ejecutable tiene resultado observado/revisado; hallazgos reproducidos de ese alcance corregidos y verificados.
- [x] Componentes afectados conservan contratos, datos, accesibilidad y regresiones focales pertinentes.
- [x] Cambios visuales tienen capturas originales y medidas válidas; compilación o mock no sustituyen el efecto prometido.
- [x] Pendientes y plan distinguen terminado/dependiente; nada tachado por falta de entorno ni app declarada libre de errores.
- [x] Entrega final enumera límites externos y siguiente acción humana concreta, sin buscar cambios cosméticos por rutina.

Si no quedan cortes ejecutables, finalizar el alcance acotado y entregar dependencias; no mantener el Goal con comprobaciones repetidas. Si un mismo impedimento hace imposible el objetivo durante tres turnos consecutivos, usar el estado bloqueado conforme al protocolo de Goal, no llamarlo completado por conveniencia.
