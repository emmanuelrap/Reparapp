# Cobro con Mercado Pago (modo de prueba)

**Estado:** listo para probar con credenciales de prueba. Nada de esto está aplicado en producción.

## Cómo funciona

- **Precios:** de 1 a 10 talleres, $169 a $549 al mes. La tabla vive en `apps/mobile/src/domain/plans.ts` (lo que se muestra) y en `private.billing_prices` (lo que se cobra). Una prueba revisa que coincidan. Más de 10 talleres es a la medida.
- **Prueba de 7 días:** empieza cuando alguien crea su primer negocio. No pide tarjeta. Hay una sola prueba por correo confirmado (en Gmail, los puntos y lo que va después de `+` no cuentan) y por teléfono del negocio. Si el correo o el teléfono ya se usaron en otra prueba, la cuenta nueva no tiene días gratis.
- **Día 8:** sin plan pagado, el negocio puede ver y editar todo lo que ya tiene, pero no registrar trabajos nuevos. Lo hace valer la base de datos (`jobs_require_plan`); la app solo muestra el mensaje.
- **Negocios que ya existían** al instalar SQL38 quedan exentos (`private.billing_exempt`), así que el taller que ya se usa no se bloquea.
- **Pago:** la app pide a la función `mp-checkout` un enlace; el servidor calcula el monto y crea la suscripción en Mercado Pago. La tarjeta se escribe en la página de Mercado Pago, nunca en la app.
- **Activación:** solo la función `mp-webhook`, cuando Mercado Pago avisa. Verifica la firma del aviso, vuelve a consultar la suscripción en la API de Mercado Pago y revisa que el monto coincida. Volver a la app desde Mercado Pago no activa nada. Un aviso repetido no aplica nada dos veces.
- **Vigencia:** hasta la fecha del siguiente cobro más 3 días de gracia. Cada cobro nuevo la extiende. Si se cancela, el acceso dura hasta que termina lo pagado.
- **Bajar de plan con más talleres abiertos:** nada se borra. Mientras haya más talleres abiertos que los que cubre el plan, no se registran trabajos nuevos; el dueño cierra en **Mis locales** los que quiera dejar en pausa y puede reabrirlos después.

## Pasos para probar (los hace Carlos)

1. En Mercado Pago Developers → Tus integraciones, crea una aplicación y copia el **Access Token de prueba**.
2. En esa aplicación, en **Webhooks**, pon la URL `https://<tu-proyecto>.supabase.co/functions/v1/mp-webhook`, activa los temas **Planes y suscripciones**, guarda y copia la **clave secreta**.
3. En Supabase → Edge Functions → Secrets, agrega estos tres. No los pegues en el chat, el repo ni el PR:
   - `MP_ACCESS_TOKEN`: el Access Token de prueba.
   - `MP_WEBHOOK_SECRET`: la clave secreta del webhook.
   - `APP_URL`: `https://reparapp-772.netlify.app`.
4. Ejecuta una vez [SQL38](../sql/38_cobro_mercado_pago.sql) en un proyecto de pruebas.
5. Despliega las funciones:
   - `supabase functions deploy mp-checkout`
   - `supabase functions deploy mp-webhook --no-verify-jwt`
6. Paga con una de las tarjetas de prueba que da Mercado Pago y revisa en **Mi suscripción** que el plan quede activo.

Para cobrar de verdad se cambia el Access Token de prueba por el de producción y se pone `onlinePaymentReady = true` en `plans.ts`.
