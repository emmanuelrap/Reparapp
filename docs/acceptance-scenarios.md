# Escenarios de aceptación V1 — pruebas por efecto observable

**Documento:** criterios de verificación por efecto observable. Ejecución y resultados en el [plan técnico](implementation-plan.md).
**Fecha:** 2026-10-02.  
**Fuente de reglas:** [Alcance V1](product-scope.md), criterios CA-01 a CA-30.  
**Recorridos:** [Flujos funcionales](functional-flows.md), FL-01 a FL-12.

Cada escenario expresa **Dado / Cuando / Entonces** y el efecto que deberá verificarse. La comprobación se realiza contra los componentes del recorrido: registros en BD, sesiones, operaciones y archivos cuando correspondan.

Los IDs identifican escenarios de forma estable; se agrupan por recorrido, no por orden numérico o de ejecución.

## Registros para la verificación

Los casos se preparan mediante INSERT en la base conforme a [verificación de BD](database-validation.md). Los importes y fechas de esta sección parametrizan las comprobaciones numéricas; no son precios o coberturas predeterminadas del producto.

- Negocios A y B, con operadores y registros separados; ningún dato personal real.
- Cliente de referencia, dos clientes homónimos y vehículos A/B con fotos sintéticas y descripciones distintas. Teléfono de prueba ausente por defecto; mensajería real no se usa hasta disponer de un destinatario de prueba autorizado.
- Servicio S1: precio acordado de ejemplo 900 MXN y plantilla de garantía de mano de obra de 2 meses, con texto de cobertura del caso. También existe un servicio sin garantía especificada.
- Pieza P1: costo interno 400 MXN, precio al cliente 600 MXN y garantía de tienda del caso de 3 meses. Tienda A; otra compra de nombre igual procede de Tienda B y tiene condiciones distintas.
- Fecha de compra de P1: 2026-10-02. Fecha prevista: 2026-10-04. Entrega efectiva de ejemplo: 2026-10-05. La preparación registra estas fechas explícitamente; no se infieren del reloj del sistema.
- S1 + P1 cobrable: total 1500 MXN. Con anticipo 400, saldo 1100. Si P1 está incluida en S1, total 900 y saldo 500 con ese anticipo. Los ejemplos evitan fracciones hasta fijar redondeos.

No guardar copias de documentos reales o usar números de terceros. Los escenarios de archivos, enlaces, acceso y restauración se ejecutan en un destino identificado, con autorización y recuperación de datos.

## 1. Recepción y servicios — FL-01, FL-02

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-01 | Cliente y vehículo existentes del negocio A. | Seleccionar ambos y guardar un nuevo motivo de ingreso. | Se crea un trabajo relacionado, sin duplicar cliente/vehículo; el motivo particular permanece consultable. |
| SC-02 | Cliente/vehículo nuevos con nombre, descripción reconocible y motivo; sin teléfono, servicio, foto o anticipo. | Guardar recepción. | Quedan cliente, vehículo y trabajo consistentes; no se inventa diagnóstico, precio, garantía o pago de cero. |
| SC-03 | Un trabajo cuyo cliente no tiene teléfono. | Intentar preparar comunicación y después continuar editando el trabajo. | Se señala la falta de destinatario; no se invoca un envío ni se bloquea el trabajo. |
| SC-04 | Formulario completo aún sin confirmación de guardado. | Fallar la conexión antes de completar la operación. | Se conserva la captura y se informa el pendiente/error; no se presenta como guardado ni se dejan relaciones incompletas. |
| SC-05 | La misma operación de recepción se guardó, pero su respuesta se perdió. | Reintentarla o hacer doble toque. | Se recupera un único resultado consistente; no aparecen clientes, vehículos o trabajos duplicados por esa operación. |
| SC-06 | Recepción válida con foto/adjunto cuya carga falla. | Guardar los registros y volver a intentar solo la carga. | Trabajo confirmado, identificación textual y carga pendiente distinguibles; al recuperar la foto aparece una sola asociación correcta. |
| SC-07 | Motivo original «se trajo por un ruido», sin diagnóstico. | Añadir servicios y una nota posterior. | El motivo no se reemplaza por el catálogo/diagnóstico; cada información conserva su significado. |
| SC-08 | S1 seleccionado con garantía ficticia de 2 meses. | Ajustar a 4 meses y editar cobertura solo en ese servicio del trabajo. | Cambia el registro concreto; S1 del catálogo y otros trabajos mantienen sus valores. El inicio no se inventa antes de entregar. |
| SC-09 | Un trabajo ya tiene condiciones copiadas de S1. | Cambiar precio, garantía y descripción de S1 en catálogo. | Solo futuras selecciones toman los nuevos valores; el trabajo anterior conserva los usados. |
| SC-10 | Un servicio o material descrito manualmente, sin catálogo. | Guardarlo en el trabajo y, después, elegir explícitamente crear una plantilla. | Se permite la operación sin catálogo; la plantilla se crea solo por la acción explícita y no contiene cliente, pagos o notas particulares. |

## 2. Materiales, tiendas y compras — FL-03

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-11 | P1 comprada el 2026-10-02 con tienda y condiciones conocidas. | Registrar compra y después utilizar la pieza el 2026-10-04. | La garantía de tienda inicia en compra; cambiar a utilizada no mueve el inicio ni genera stock o cargos por sí mismo. |
| SC-12 | Pieza pendiente con fecha de compra o condiciones desconocidas. | Guardar el material y consultar garantía. | Se conserva el pendiente sin tienda ficticia o vigencia inventada; faltan datos no se interpreta como ausencia de cobertura. |
| SC-13 | Dos adquisiciones de nombre igual y condiciones de tiendas distintas. | Elegir plantilla y registrar cada compra concreta. | Cada registro conserva tienda/condiciones correctas; no se aplica una plantilla de otra tienda ni se agrupan garantías distintas. |
| SC-14 | Una herramienta de ejemplo para el taller y una entrada de catálogo. | Registrar su adquisición/garantía sin trabajo de cliente. | Se conserva el antecedente; no se cobra al cliente ni se marca instalada. Crear solo catálogo no acredita compra o inicio de garantía. |
| SC-48 | Un material conseguido pero todavía no utilizado. | Consultar y actualizar su situación a utilizado. | Ambos estados son distinguibles en Materiales e insumos; no se simula inventario ni se modifica la fecha de compra. |

## 3. Importes y pagos — FL-04

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-15 | S1 + P1 cobrable, total acordado 1500 MXN. | Registrar anticipo 400, reintentar esa misma operación y luego registrar pago 1100. | Saldo pasa de 1100 a 0 con dos movimientos conservados, sin duplicar el anticipo por reintento; no cambia por ello el estado operativo. También se permite continuar sin anticipo. |
| SC-16 | Recepción sin total acordado suficiente. | Consultar pagos/saldo, con o sin un movimiento existente. | No se muestra saldo cero ni «pagado» por ausencia de precio; el saldo está sin determinar. |
| SC-17 | P1 incluida en el precio 900 MXN de S1 y anticipo 400. | Revisar total/saldo. | Total 900 y saldo 500; no se suma otra vez el precio 600 de P1 ni se usa su costo interno como precio al cliente. |
| SC-18 | Un pago 400 registrado erróneamente; el importe confirmado era 300. | Corregir mediante movimientos relacionados con motivo; probar también una devolución registrada. | El original permanece trazable y el neto refleja el dato confirmado; no se borra historial ni se ejecuta transferencia. Representación exacta pendiente P-03. |
| SC-19 | Total 1500 y pagos netos 1600. | Consultar saldo. | Se reconoce saldo a favor de 100; no se oculta como cero ni se realiza devolución automática. |
| SC-20 | Precio acordado con pagos previos o comunicación preparada. | Cambiarlo mediante revisión/motivo; probar cancelación y entrega por separado. | Antecedentes y pagos permanecen; saldo se recalcula desde los nuevos datos confirmados. Cancelación/entrega no generan liquidaciones o devoluciones. |

## 4. Avance, entrega y garantías — FL-05, FL-07, FL-08

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-21 | Un trabajo Nuevo y la matriz propuesta del alcance. | Probar una transición permitida y el salto directo Nuevo → Entregado. | La primera conserva actor/fecha; el salto se rechaza sin cambiar estado o garantía. Matriz sujeta a revisión P-01. |
| SC-22 | Un trabajo En proceso. | Intentar Detenido sin motivo y repetir con motivo y siguiente acción. | Sin motivo no cambia; con motivo quedan estado y seguimiento trazables. Cambios de pago/material no se confunden con este estado. |
| SC-23 | Un trabajo En proceso listo y la pieza ya comprada. | Confirmar Terminado y repetir la misma operación. | Una transición y un borrador final para el evento; no se entrega, cobra o inicia mano de obra. La garantía de pieza conserva compra. |
| SC-24 | Terminación guardada y preparación del mensaje fallida. | Consultar el trabajo y recuperar la comunicación. | Sigue Terminado y localizable; se recupera el pendiente sin crear otro trabajo o fingir envío. |
| SC-25 | Un Terminado con mensaje anterior preparado. | Reabrir con motivo; después volver a terminar mediante una transición válida. | Historial de ciclos distinguible; no se reenvía el mensaje anterior. El evento nuevo se controla según ciclo acordado P-04. |
| SC-26 | P1 comprada el 2026-10-02, entrega prevista 2026-10-04 y trabajo listo. | Confirmar entrega efectiva 2026-10-05. | Mano de obra inicia 2026-10-05; tienda conserva 2026-10-02. Fecha prevista no inicia cobertura. Vencimientos exactos requieren P-02. |
| SC-27 | Entrega efectiva ya confirmada. | Repetir la misma confirmación y corregir explícitamente su fecha con motivo. | Reintento no reinicia garantía; la corrección mantiene fecha anterior/autor/motivo. Entrega marcada por error requiere el caso especial P-01, no reapertura ordinaria. |
| SC-28 | Condiciones sin duración o pieza sin fecha de compra. | Consultar vigencia y registrar la entrega real disponible. | Se conserva lo conocido, incluida entrega/inicio de mano de obra cuando corresponda; no se inventa vencimiento ni inicio de compra y no se etiqueta sin garantía. |
| SC-29 | Una condición dependiente de kilómetros, sin lectura actual o sin regla de combinación conocida. | Consultar vigencia. | Datos faltantes señalados; no se declara cobertura válida/vencida ni se resuelve el caso automáticamente solo por fecha. |
| SC-30 | Un trabajo entregado con servicio y pieza identificados; el cliente vuelve. | Registrar revisión, resolución y una intervención/sustitución relacionada. | Antecedente original y pieza anterior permanecen; nueva pieza tiene su adquisición/condiciones. No se reinician garantías ajenas ni se presume gratuidad/aprobación de tienda. |

## 5. Comunicación y notificaciones — FL-06, FL-09

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-31 | Trabajo en Nuevo, En proceso, Detenido, Terminado, Entregado o Cancelado; destinatario de prueba autorizado. | Preparar plantilla de avance/detención y seleccionar imagen desde cada estado. | Vista previa editable y contenido seleccionado; ni estado, pagos ni entrega cambian. Ruta real de texto/archivo requiere P-05 y prueba Android. |
| SC-32 | Un mensaje preparado y WhatsApp abierto por acción del operador. | Cancelar, regresar o no disponer de confirmación del canal. | El registro no afirma enviado/entregado/leído; sigue distinguible de cualquier resultado realmente confirmado. |
| SC-33 | El mismo intento de compartir ha quedado pendiente; también existe opción de preparar otro mensaje manual. | Recuperar ese intento y luego crear explícitamente otro. | Reintento no duplica el registro ni inventa un envío; intención nueva queda distinguida. Sin teléfono no se inicia envío. No se garantiza evitar repeticiones que el operador haga manualmente en WhatsApp. |
| SC-34 | Enlace de consulta de prueba y contenido público seleccionado. | Consultarlo, intentar otro trabajo y luego revocarlo/caducarlo. | Solo contenido autorizado; no aparecen costos, notas, comprobantes internos o historial completo del vehículo. Enlace retirado deja de dar acceso. Mecanismo requiere P-06. |
| SC-35 | Regla acordada y origen aplicable; app cerrada. | Ejecutar el proceso programado y repetir la misma evaluación; abrir después la bandeja. | Un aviso persistido por esa condición/ciclo, localizable sin haber abierto la app; no se declara push de Android. Leerlo no resuelve su origen. Requiere P-04. |
| SC-36 | Aviso por fecha/material/revisión y su origen. | Cambiar fecha, conseguir/resolver el pendiente o cancelar el origen, según el caso. | Avisos obsoletos actualizados/retirados con rastro; no quedan pendientes falsos ni nuevos duplicados. Un nuevo disparo depende del ciclo definido P-04. |

## 6. Consulta, resguardo, ajustes e IA — FL-01, FL-10, FL-11, FL-12

| ID | Dado | Cuando | Entonces |
| --- | --- | --- | --- |
| SC-37 | Clientes homónimos y vehículos de descripción parecida con miniaturas distintas. | Buscar, reconocer vehículo y abrir trabajo/historial. | Se selecciona el registro correcto sin depender solo de fecha/nombre; falta de foto conserva descripción, no acceso al historial completo para el cliente. |
| SC-38 | Negocios A y B con registros, archivos y avisos distintos. | Operador A intenta leer/modificar B mediante interfaz, acceso directo y procesos de prueba. | No obtiene datos/archivos ni modifica avisos/operaciones ajenas; probar también el origen del proceso automatizado. No basta ocultar la fila en UI. Requiere diseño P-06. |
| SC-39 | Dos dispositivos tienen versiones distintas del mismo trabajo. | El segundo guarda después de un cambio del primero. | Se detecta el conflicto, conserva la captura y permite revisar; no sobreescribe silenciosamente el dato más reciente. |
| SC-40 | Trabajo con plantilla, tienda, cliente, pieza y pagos relacionados. | Archivar una ficha reutilizable y cancelar el trabajo. | Se mantienen antecedentes, condiciones, pagos y archivos consultables para el operador autorizado; no se borran ni devuelven importes automáticamente. |
| SC-41 | Conjunto ficticio de registros y archivos vinculados. | Exportar lo autorizado, respaldar y restaurar en entorno de prueba. | Se comprueban registros, vínculos y contenido de fotos/comprobantes recuperados; un CSV o listado de nombres de archivos no basta. Requiere P-06. |
| SC-42 | Archivo que supera un límite acordado o carga interrumpida. | Intentar adjuntarlo a vehículo/pieza/trabajo. | Error específico y registro conservado; no se afirma archivo guardado ni se expone públicamente. Reintento permitido según política P-05. |
| SC-43 | Nota sin precio, teléfono o condiciones de garantía; proveedor de IA de prueba devuelve un dato no respaldado. | Solicitar organizar texto o redactar aviso. | No se guarda automáticamente ni se presenta un dato ausente como confirmado; original interno y revisión manual. No se comunica un compromiso inventado. |
| SC-44 | Formulario/nota y límite de IA alcanzado o proveedor fallido. | Intentar asistencia y luego continuar manualmente. | Captura y lectura de antecedentes permanecen; no se realizan llamadas ilimitadas ni se exige IA para guardar o cambiar estado. Requiere política técnica P-07. |
| SC-45 | Trabajo y borrador guardados; ajustes de otro negocio separados. | Cambiar plantilla de mensaje/garantía y revisar ejemplo ficticio. | Vista previa y futuras selecciones reflejan el cambio; trabajos, garantías y comunicaciones guardadas permanecen; otro negocio no cambia. |
| SC-46 | Prototipo funcional y los tres casos de la guía del taller. | El operador realiza recepción, avance/mensaje, entrega y regreso por garantía sin intervención del desarrollador. | Localiza antecedentes y explica pendientes; se registran pasos difíciles y correcciones. Resultado pendiente de observación real, sin promesa de ahorro. |
| SC-47 | Cuenta de prueba con acceso identificado. | Cerrar sesión, intentar acceder al panel y completar recuperación de acceso por el mecanismo autorizado. | No hay lectura interna sin acceso válido; recuperación no da acceso a otro negocio. Mecanismo y prueba requieren P-06. |

## Trazabilidad de los criterios del alcance

Cada CA tiene al menos un escenario diseñado; esto no equivale a cobertura de código ni a pruebas pasadas.

| Criterio | Escenarios |
| --- | --- |
| CA-01 | SC-01, SC-02, SC-05 |
| CA-02 | SC-03, SC-33 |
| CA-03 | SC-08, SC-09, SC-10 |
| CA-04 | SC-43, SC-44 |
| CA-05 | SC-21, SC-22, SC-37 |
| CA-06 | SC-11, SC-12, SC-48 |
| CA-07 | SC-15, SC-18, SC-19, SC-20 |
| CA-08 | SC-23, SC-24, SC-25 |
| CA-09 | SC-31, SC-32, SC-33 |
| CA-10 | SC-34, SC-45 |
| CA-11 | SC-38, SC-47 |
| CA-12 | SC-04, SC-05, SC-06, SC-39 |
| CA-13 | SC-35 |
| CA-14 | SC-46 |
| CA-15 | SC-08, SC-09, SC-28, SC-43, SC-45 |
| CA-16 | SC-11, SC-13, SC-30, SC-34 |
| CA-17 | SC-30 |
| CA-18 | SC-28, SC-29 |
| CA-19 | SC-10, SC-11, SC-12, SC-13, SC-14, SC-40 |
| CA-20 | SC-15, SC-16, SC-17, SC-18, SC-19, SC-20 |
| CA-21 | SC-35, SC-36 |
| CA-22 | SC-21, SC-25, SC-36 |
| CA-23 | SC-06, SC-42 |
| CA-24 | SC-40, SC-41 |
| CA-25 | SC-39 |
| CA-26 | SC-02, SC-07, SC-15 |
| CA-27 | SC-06, SC-37 |
| CA-28 | SC-11, SC-12, SC-23, SC-26, SC-27, SC-28 |
| CA-29 | SC-08, SC-09, SC-13, SC-14, SC-45 |
| CA-30 | SC-31, SC-32, SC-33 |

## Pendientes de precisión antes de implementar el caso afectado

No son nuevos módulos ni cambios de las reglas ya confirmadas. Las políticas comerciales las aporta operador/tienda; el desarrollador propone y valida la representación técnica.

| ID | Decisión/evidencia pendiente | Casos afectados |
| --- | --- | --- |
| P-01 | Revisar matriz propuesta con el recorrido; diseñar corrección de entrega marcada por error y sus permisos, sin borrar antecedentes o simular atención nueva. | SC-21, SC-25, SC-27 |
| P-02 | Cálculo de meses/calendario, fecha límite inclusiva/exclusiva, zona horaria y combinación con uso cuando exista. Agregar después ejemplos exactos de fin de mes/año bisiesto y vencimiento. Los eventos de compra/entrega ya están definidos. | SC-26, SC-28, SC-29 |
| P-03 | Precisión/redondeo de cantidades/importes y representación de anulación/corrección/devolución. Agregar casos fraccionarios y validación de importes sin cambiar el saldo conceptual. | SC-15 a SC-20 |
| P-04 | Anticipación/frecuencia técnica, identidad de condición/ciclo, nuevo disparo tras cambio de fecha/reapertura, actualización de avisos y recuperación del proceso. Sin horarios de atención. | SC-23, SC-25, SC-35, SC-36 |
| P-05 | React Native + Expo + TypeScript + Paper confirmados; fijar versiones e integración y verificar Android/cámara/compartir imagen+texto; tipos/tamaños/cuotas de archivos y errores concretos. | SC-06, SC-31, SC-32, SC-42 |
| P-06 | Diseño de acceso/recuperación, aislamiento, enlaces limitados/revocación, archivo/eliminación autorizada, exportación y restauración de archivos. | SC-34, SC-38, SC-40, SC-41, SC-47 |
| P-07 | Proveedor/política de IA, límites de consumo y minimización de información enviada; probar validación del borrador con datos adversos/faltantes. | SC-43, SC-44 |

## Cómo registrar resultados cuando exista implementación

Para cada escenario registrar revisión probada, datos ficticios, pasos realizados, resultado observado y evidencia proporcional al efecto. Estados de ejecución: no ejecutado, aprobado, fallido o pendiente por decisión/entorno. No rellenar aprobados automáticamente por validación de Markdown, compilación o una pantalla aislada.

La entrega exige observar los efectos persistidos y comprobar límites de privacidad/fallos, no solo respuestas exitosas. Las pruebas reales y sus resultados se incorporarán en el flujo de desarrollo correspondiente; este documento conserva escenarios, no una bitácora de ejecuciones.
