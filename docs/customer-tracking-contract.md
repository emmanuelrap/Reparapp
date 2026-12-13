# Seguimiento privado del cliente

## Uso

Propietario → Detalle → Seguimiento privado → Administrar enlace → Crear. Confirmación concreta del equipo antes de conceder consulta; vigencia 7 días. Copiar solo al cliente correcto. No envía mensajes. Cualquiera con el enlace puede leerlo; no es identificación del cliente ni cuenta Auth. Puede revocarse todo el conjunto de enlaces actuales del trabajo, sin eliminarlo ni alterar usuarios. Cancelados no crean enlaces nuevos; enlaces previos pueden mostrar el estado cancelado.

El destinatario abre el enlace sin registrarse: negocio, equipo, estado actual, fecha estimada y última versión del presupuesto (conceptos/precios y respuesta registrada). Consulta manual con Actualizar, no actualizaciones push. La respuesta presupuestada no es firma, no se extiende a cambios posteriores y no puede modificarse desde el portal. No muestra nombre/teléfono/domicilio del cliente, identificadores internos, notas, diagnóstico, costos, fotos ni todos los trabajos. Presupuesto no equivale al total actual de cargos.

La lectura valida cantidades, precios y totales con los mismos límites de conceptos y presupuesto antes de mostrarlos. Una respuesta inconsistente se rechaza, no se corrige inventando un importe.

## Seguridad y recuperación SQL32

- Secreto aleatorio criptográfico de 32 bytes, 64 hex; únicamente hash SHA256 en tabla privada, nunca token crudo. Índice único para consulta por hash. No se registra en logs/evidencias, AsyncStorage ni exportación.
- URL en fragmento `#seguimiento=...` para no enviarlo en la petición del documento; app limpia barra/historial al abrirlo y conserva secreto solo en memoria. No usar analítica o recursos externos capaces de leerlo. Al recargar después de limpiar debe abrirse otra vez el enlace original.
- URL pública HTTPS en `EXPO_PUBLIC_CUSTOMER_PORTAL_URL`; sin credenciales/query/hash. En web local se permite localhost explícitamente con aviso de que solo funciona en esa computadora. No es portal publicado ni enlace utilizable desde el teléfono del cliente.
- RPC anónima solo para ese secreto; vencido, revocado, desconocido o creador sin membresía de propietario activa son indistinguibles. Comprobar acceso del creador en cada consulta.
- Rol definer NOLOGIN/NOBYPASSRLS, sin privilegios Auth/DDL ni membresía delegada. Solo columnas públicas necesarias de fuentes; RLS de ese rol permite las lecturas del RPC-capability, sin conceder SELECT de fuentes a anon. No ejecutar consultas arbitrarias bajo ese rol ni agregar nuevas funciones sin revisión de scope. Administración exige propietario real vía helper existente, nunca un campo actor enviado por el cliente.
- Creación idempotente por operación/secreto/scope. Reintento no renueva vencimiento ni revive revocado. Límite técnico 100 enlaces históricos por trabajo; no es plan comercial. Si se pierde respuesta, reintentar conserva secreto mientras la pantalla siga abierta. Al salir no se recupera el secreto: consultar enlaces, revocar y crear otro con confirmación.
- No hay aceptación de presupuesto, pagos, carga de archivos o mensajería automática desde este portal. No habilitar nada de eso por inferencia.

## Puesta en marcha

Secuencia de hosting/compilación y prueba externa: [publicación web](web-publication.md).

SQL32 manual una vez después de SQL31. Antes de producción: host HTTPS propio, política de privacidad, límites/rate limiting del proveedor/gateway y revisión de acceso/caché. Token de alta entropía evita enumeración práctica pero no sustituye protección contra abuso volumétrico. Pruebas locales no acreditan publicación ni permisos del entorno remoto. No generar enlaces reales durante QA sin consentimiento concreto; usar registros ficticios propios.
