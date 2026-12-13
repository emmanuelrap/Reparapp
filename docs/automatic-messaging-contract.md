# Mensajes automáticos: integración pendiente

Los avisos internos y los mensajes al cliente son procesos diferentes. Actualmente la app prepara mensajes y registra su historial; abrir WhatsApp o crear un aviso de terminación **no acredita entrega**.

## Condiciones antes de activar envío

1. Elegir proveedor oficial y canal, número emisor, costos y límites. Verificar consentimiento del destinatario, plantillas y ventana de conversación del proveedor.
2. Configurar credenciales únicamente en servidor, nunca variables `EXPO_PUBLIC`, almacenamiento de la app o SQL compartido.
3. Propietario activa eventos y plantillas del negocio. Por defecto no hay envío automático. Tomar copia del destinatario y contenido público autorizado; excluir notas internas, reclamaciones privadas y medios no seleccionados.
4. Registrar una salida persistente por negocio/trabajo/evento/versión con unicidad, estados `pending`, `processing`, `sent`, `failed`, `cancelled`. Revalidar acceso/configuración antes del despacho, no duplicar tras una respuesta incierta.
5. Un worker del servidor procesa la cola aun con la app cerrada. Reintentos con límite, espera, lease y clave del proveedor; si el proveedor no permite idempotencia, reconciliar su ID antes de repetir. Nunca afirmar exactamente una entrega sin ese contrato.
6. Webhooks autenticados reconcilian ID y estado del proveedor. Distinguir solicitud aceptada, enviada y entregada. Mostrar fallo y recuperación manual sin ocultar el historial.

## Alcance de configuración y prueba

También el correo de registro/recuperación requiere configuración de Auth: dirección HTTPS publicada y autorizada, confirmación habilitada, SMTP propio y límites revisados. Reenviar confirmación no cambia estos ajustes ni demuestra entrega. [API oficial de reenvío](https://supabase.com/docs/reference/javascript/auth-resend).

La ejecución programada puede utilizar un servicio de servidor; [Supabase Cron](https://supabase.com/docs/guides/cron) admite trabajos SQL/HTTP, pero no instala por sí mismo un proveedor ni acredita entrega.

La cola, worker, webhooks y conexión a proveedor **no están implementados ni desplegados** en este corte. No habilitar un botón que simule su éxito. El siguiente corte comienza por escoger el proveedor y cerrar su contrato; no es necesario cambiar los avisos internos para hacerlo.
