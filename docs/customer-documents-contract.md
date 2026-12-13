# Documentos PDF y reportes

## Recorrido

- Detalle → Documentos para el cliente → PDF de recepción; conserva referencia, fecha de recepción, cliente, equipo e ingreso reportado. La identidad usa la ficha actual: no se presenta como recibo original firmado.
- Presupuesto y autorización → versión → PDF de esa versión; copia inmutable de conceptos, precio y respuesta registrada por el negocio, sin nota privada de la respuesta.
- Después de entregar → PDF de entrega; exige estado entregado y fecha efectiva. Incluye resumen público de conceptos, pagos netos/saldo y condiciones de garantía registradas; no aprueba reclamaciones.
- Inicio → Reportes por periodo, solo propietario. Consulta explícita de fechas reales AAAA-MM-DD, inclusivas, máximo 366 días. No modifica datos.

## PDF compartido

Generación local con `pdf-lib`, sin subir archivos ni cargar fuentes/recursos externos. Fuente Helvetica con acentos españoles; caracteres no soportados producen error explícito, nunca sustitución silenciosa. Máximo 250 páginas/10 MB; contenido no se trunca. Web solicita descarga; nativo abre selector. Ninguno confirma guardado, envío o recepción por el cliente. Caché nativa separada por actor/negocio/trabajo/hash; eliminación del caché corresponde al sistema. No es factura, firma digital ni comprobante bancario. No cambia estados, presupuestos ni pagos.

Lista positiva de campos públicos; jamás serializar objetos del detalle. No incluye domicilios/teléfonos del cliente, diagnóstico interno, notas, costos de compra ni referencias de usuarios. Se rechazan lecturas mezcladas de versiones y se revalida acceso antes de guardar. Recepción sí incluye el motivo reportado, que debe capturarse apto para el cliente.

La descarga web libera su URL local temporal de forma diferida también si falla crear o activar el enlace. Un reintento solicita una nueva descarga; no confirma que la copia anterior se haya guardado ni modifica registros.


Si falla la preparación o el guardado del PDF después de consultar el periodo, el reporte consultado permanece visible y se informa que el resultado del PDF no está confirmado. Los caracteres que la fuente no admite se identifican en el aviso; no se sustituyen. Un rechazo de acceso o configuración retira los resultados.

## Reporte SQL31

`read_business_period` exige propietario activo, negocio y fechas; consulta consistente en una sentencia y zona del negocio. Pagos netos por `paid_on`: anulaciones descuentan en la fecha original, incluso si se anulan después; no es flujo de caja histórico ni ganancias. Incluye pagos de trabajos cancelados si el movimiento no se anuló. Trabajos recibidos por creación en la zona; terminación cuenta trabajos distintos con evento `status_changed`→`completed` en el periodo, incluso si posteriormente regresan a proceso.

Saldo es actual de la cohorte recibida en el periodo, no saldo histórico al cierre. Excluye cancelados; sin conceptos/precios se cuenta como sin total, no saldo cero conocido. Servicios frecuentes: hasta 20 pares nombre/unidad, cantidad realizada y trabajos distintos, de esa misma cohorte; excluye cancelados. No agrupar por catálogo porque los nombres históricos pueden cambiar. PDF de reporte es **privado**, no se envía al cliente.

La respuesta debe incluir una zona horaria explícita y válida; su ausencia se rechaza, no se sustituye por la zona del dispositivo. Las consultas canceladas no entregan resultados tardíos; un fallo de transporte permite una nueva consulta explícita del mismo periodo sin cambiar datos.

## Dependencias y verificación

SQL31 manual después de SQL30, una vez. PDFs de trabajos usan lecturas existentes, sin migración nueva. Metro resuelve `pdf-lib` al UMD oficial autocontenido porque el ESM/`tslib` falló en la app; no se parchea `node_modules`. Pruebas y cobertura conectada viven en el plan/corte; no inferir verificación remota del SQL local.
