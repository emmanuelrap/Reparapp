# Publicar la app y el seguimiento web

Publicar es servir la versión web en un host HTTPS accesible fuera de la computadora. Supabase sigue alojando Auth, datos y archivos privados; el hosting sirve la interfaz, no una copia de la BD. Subir la app completa hace accesibles sus pantallas públicas; las privadas siguen requiriendo sesión y permisos. No es un despliegue limitado exclusivamente al portal.

## Antes de publicar

1. Elegir proveedor, cuenta y host de pruebas explícitos. No contratar, cambiar DNS, vincular cuentas ni desplegar sin confirmar el destino.
2. Exportar la SPA existente (React Navigation, sin Expo Router) con `npx expo export -p web --clear`. Resultado `apps/mobile/dist`; validar localmente antes de subir. No publicar código fuente, `.env.local`, `.atl`, SQL, fixtures, documentos de QA ni archivos personales.
3. Variables **públicas** de compilación: `EXPO_PUBLIC_DATA_MODE=supabase`, URL y clave publishable del proyecto aprobado; `EXPO_PUBLIC_CUSTOMER_PORTAL_URL` con el host HTTPS definitivo sin query/fragmento. Nunca contraseña, service_role, SMTP ni clave Resend. Cambiar una variable pública requiere nueva compilación. Usa `--clear` y verifica en el navegador la versión resultante: Metro reutilizó un bundle con el modo anterior al cambiar solo la variable de entorno sin limpiar la caché.
4. Hosting con fallback SPA hacia `index.html` para rutas de navegación y HTTPS válido. No incluir analítica/scripts de terceros que puedan leer secretos de enlaces. Evitar caché pública de respuestas privadas y revisar encabezados, sesiones y abuso antes de clientes reales.
5. En Supabase, el usuario agrega la URL exacta de retorno permitida y Site URL correspondiente según [guía Auth](auth-email-setup.md); no reemplazar localhost si sigue siendo necesario para desarrollo. No usar comodines amplios por comodidad.
6. Revisar privacidad, términos, límites/rate limiting del RPC público y backup/restauración. Exportar o tener HTTPS no resuelve estos gates.

## Aislar el ensayo de acceso

- Antes de compilar para un destino conectado, identificar el host HTTPS y el proyecto Supabase de pruebas. Usar cuentas, datos y remitentes controlados; no apuntar el piloto de publicación a un proyecto compartido por inferencia.
- **Confirmación:** la web HTTPS envía su propia raíz como retorno de alta y reenvío. Agrega esa raíz exacta a Redirect URLs y no cambies Site URL en el proyecto compartido. Comprueba con un correo nuevo después de publicar la compilación actualizada.
- **Recuperación:** el código se introduce en la app del host publicado. Comprobar recepción, cambio y nuevo acceso con una cuenta de prueba, sin guardar ni compartir código o contraseña.
- **Invitación:** generar el enlace desde el host de pruebas; probar desde una sesión separada el correo autorizado y el rol asignado. No confundir la invitación del negocio con una cuenta del equipo de Supabase.
- **Seguimiento:** comprobar desde una sesión sin autenticación los únicos campos permitidos, la limpieza del token de la barra de direcciones y la revocación; probar el enlace revocado en una nueva sesión. No guardar el enlace completo en informes ni consola.

## Prueba de publicación

- Abrir desde otro dispositivo y recargar una ruta interna; no depender del servidor8081.
- Confirmación/recuperación regresan al host correcto; no cambiar contraseñas de usuarios para QA.
- Propietario/operador conservan permisos; visitante no entra a listados ni datos privados.
- Crear enlace solo para un ficticio nuevo con consentimiento, abrir sin sesión, comprobar lista positiva y revocar; URL no conserva el fragmento y ningún log/evidencia guarda el secreto.
- PDF funciona en exportación de producción y no contiene campos privados. Enlace localhost anterior no se convierte automáticamente en público: generar uno nuevo desde el host elegido y retirar el anterior.

## Opciones compatibles

Expo documenta EAS Hosting y proveedores de hosting externos. Para esta SPA basta alojamiento estático con fallback; no se requiere migrar el framework. Se decide proveedor/costo después de conocer la cuenta/infraestructura del propietario; no se promete un plan gratuito comercial.

Fuente oficial: [Publicar sitios Expo](https://docs.expo.dev/guides/publishing-websites/). Contratos: [seguimiento privado](customer-tracking-contract.md), [conexión](supabase-connection.md), [respaldo](backup-recovery.md). Evidencia y gates pendientes viven en el plan, no en esta guía.
