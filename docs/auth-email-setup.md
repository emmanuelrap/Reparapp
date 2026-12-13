# Activar correos de acceso

Configurar en el panel de Supabase **el envío SMTP, las dos plantillas y la URL de regreso**. No ejecutar SQL ni introducir claves de servidor en la app.

Esta guía configura correo de cuentas de propietario y operador. Los mensajes de avance al cliente utilizan su teléfono y el [flujo de comunicación](customer-communication-contract.md); no se habilitan aquí.

## 1. Preparar el envío

En Authentication, abrir la configuración de **SMTP** y utilizar los datos de un proveedor de correo transaccional. Guardar antes una copia privada de la configuración y plantillas anteriores, sin incluir contraseñas en documentación o capturas.

| Campo | Valor que debes obtener |
| --- | --- |
| Sender email | Dirección de envío autorizada por el proveedor |
| Sender name | Nombre público de la aplicación |
| Host y Port | Servidor y puerto SMTP del proveedor |
| Username y Password | Credenciales SMTP; introducirlas solamente en Supabase |

El Gmail del destinatario **no es el remitente ni una credencial SMTP**. No compartir su contraseña ni usarla en este formulario. Verificar dominio/remitente y registros DNS según el proveedor; para un dominio propio, configurar SPF/DKIM y DMARC. Desactivar seguimiento que reescriba enlaces de autenticación.

Sin SMTP propio, el servicio predeterminado restringe destinatarios a miembros del equipo de la organización Supabase, aplica límites reducidos y no es un servicio de producción. No incorporar trabajadores/clientes al equipo de Supabase para superar esa restricción; son cuentas de la app, no administradores de infraestructura. [Configuración SMTP oficial](https://supabase.com/docs/guides/auth/auth-smtp).

## 2. Copiar las plantillas

En **Authentication → Email Templates**, reemplazar el cuerpo por el contenido completo del archivo correspondiente:

| Plantilla de Supabase | Asunto | Archivo |
| --- | --- | --- |
| Confirm sign up | Confirma tu correo | [confirmation.html](auth-email-templates/confirmation.html) |
| Reset password | Recupera tu acceso | [recovery.html](auth-email-templates/recovery.html) |

Conservar literalmente las variables: `{{ .ConfirmationURL }}` verifica el correo en Supabase; `{{ .Token }}` muestra el código de recuperación. No reemplazarlas por un enlace fijo, un código de ejemplo ni datos personales. No modificar Magic Link o Invite User para instalar estas plantillas: la invitación del negocio es un proceso propio de la app, no una invitación administrativa de Supabase.

La recuperación acepta códigos numéricos de **6 a 10 dígitos**, incluidos los de ocho. La longitud corresponde a la configuración de Auth; la [implementación oficial](https://github.com/supabase/auth/blob/master/internal/conf/configuration.go) admite ese rango para Mailer.OtpLength, aunque el ejemplo de la documentación de plantillas mencione seis. Introducir el código completo, conservando ceros iniciales: no acortarlo ni cambiar la configuración para adaptarla a una restricción de la pantalla. El servidor comprueba código, vigencia y uso. Mantener **Confirm email** activado. La vigencia configurada en Email OTP expiration también afecta enlaces de confirmación y recuperación; no prometer una duración en el mensaje sin comprobarla. [Variables y plantillas oficiales](https://supabase.com/docs/guides/auth/auth-email-templates), [vigencia de OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless).

## 3. Configurar la URL de regreso

En **Authentication → URL Configuration**, revisar **Site URL**. La web HTTPS envía el origen actual con barra final como `emailRedirectTo` al registrar o reenviar. Agrega la URL HTTPS exacta en Redirect URLs y conserva Site URL como respaldo para localhost y nativo. Los correos ya emitidos no cambian.

- Para comprobar el registro desde esta misma PC: `http://localhost:8081/`, con el servidor encendido y el enlace abierto en la misma PC. Es una dirección local, no pública.
- Para ofrecer el servicio: utilizar la URL HTTPS real de la app publicada. No inventar un dominio ni utilizar la dirección del proyecto Supabase como dirección de la app.
- Revisar Redirect URLs; permitir solo destinos controlados y exactos en producción, sin comodines generales.
- La app web muestra el resultado tras validar el correo con Auth y limpia los parámetros de sesión de la URL. Continuar al acceso e iniciar sesión manualmente; no importa automáticamente la sesión del enlace ni implementa una ruta `/auth/confirm` propia. El [contrato de acceso](access-and-onboarding.md#regreso-del-correo-de-confirmación) define estados y límites.

La recuperación utiliza el código en la app y no necesita un enlace a una pantalla de cambio de contraseña. No sustituir la plantilla por el enlace de recuperación predeterminado: ese recorrido es distinto del implementado. [Configuración de URL oficial](https://supabase.com/docs/guides/auth/redirect-urls).

## 4. Comprobar el recorrido completo

Usar un correo propio que se pueda consultar. Elegir contraseñas personalmente; no publicarlas en el chat, evidencia o archivos. Una respuesta correcta de la app **no demuestra entrega del correo**.

| Comprobación | Resultado esperado |
| --- | --- |
| Crear cuenta de propietario | Correo recibido; sin acceso al negocio por el registro solamente |
| Abrir Confirmar correo | Correo confirmado en Auth; regreso a una URL controlada |
| Iniciar sesión y configurar negocio | Perfil y membresía propia creados mediante el flujo de la app |
| Registrar operador desde su invitación | Confirmar correo, volver al enlace y aceptar; no crear otro negocio |
| Olvidé mi contraseña, cuenta existente | Correo recibido con código; validar en la pantalla de la app |
| Guardar nueva contraseña | Cierre de sesión local y acceso posterior con contraseña nueva |
| Código vencido/reutilizado | Sin cambio de contraseña; solicitar otro código respetando límites |
| Solicitud para cuenta inexistente | Respuesta genérica; no revelar existencia ni crear una cuenta |

Registrar fecha, tipo de prueba, recepción efectiva y resultado del acceso, nunca códigos, enlaces de confirmación, contraseñas o capturas de la bandeja personal. No considerar terminado el recorrido por la vista previa de la plantilla.

## Diagnóstico rápido

| Problema | Revisar |
| --- | --- |
| Email address not authorized | Restricción del SMTP predeterminado; configurar proveedor propio |
| No llega | Spam, remitente verificado, registros del proveedor y límites de Auth; no reenviar en bucle |
| Regresa a localhost:3000 | Site URL aún predeterminada o enlace emitido antes del cambio |
| Código rechazado | Plantilla Reset password, correo correcto, longitud, vigencia y uso previo |
| Confirmar no da acceso al negocio | Iniciar sesión y completar configuración/aceptación; el correo no concede rol |

Ante un fallo de configuración, restaurar los valores anteriores desde la copia privada y repetir solo con una cuenta controlada. No desactivar confirmación, RLS ni permisos para resolver un fallo de envío. El estado de implementación y las pruebas pendientes se registran en el [plan técnico](implementation-plan.md), no en las plantillas.
