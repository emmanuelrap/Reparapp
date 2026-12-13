# Goal — acceso y casos límite actuales

**Estado de herramienta: complete**, confirmado15/10/2026 tras la [auditoría requisito por requisito](../.atl/goal-acceso-limites-20261015/CIERRE-REAL.md). El bloqueo anterior se resolvió con elección de Supabase actual, alta Auth humana y autorización específica de fixtures/ciclo; L01–L03 comprobados conectados. Sin presupuesto artificial ni alarmas; no reactiva el Goal de diseño cerrado ni el lector. Este cierre corresponde al alcance finito siguiente, no a toda combinación posible o al lanzamiento comercial.

## Resultado y fuentes

Dejar sólidos los recorridos existentes de recuperación e invitaciones y los límites de locales/trabajadores, vencimiento y roles por negocio. Corregir defectos reproducidos, no agregar funcionalidades ni otra política comercial.

- [Acceso y cuentas](access-and-onboarding.md): identidad, recuperación, invitaciones y roles.
- [Suscripciones](subscriptions-contract.md): capacidades y comportamiento al vencer.
- [Correos Auth](auth-email-setup.md): plantilla de código y verificación con el titular.
- [Pendientes](pendientes.md): casillas verificadas; [plan técnico](implementation-plan.md): estado global.
- [Evidencia de este Goal](../.atl/goal-acceso-limites-20261015/ESTADO.md): matriz operativa y siguientes acciones.

## Matriz finita

| ID | Efecto requerido | Cierre permitido |
| --- | --- | --- |
| G00 | Conciliar evidencia previa y estado actual una sola vez | Reconocer aceptación positiva y pruebas locales ya cerradas; no volver a ejecutarlas por un pendiente genérico antiguo. |
| A01 | Recuperar acceso real por código de una cuenta controlada | Solicitud y recepción observadas, código validado, contraseña elegida/cambiada por el titular, cierre confirmado y acceso posterior; sin guardar código/contraseña ni certificar entrega por respuesta del API. |
| A02 | Invitación positiva y errores de destinatario, vigencia, revocación y repetición | Conservar aceptación conectada ya acreditada; conciliar errores cliente/SQL existentes y nombrar solo el hueco restante. Cualquier nueva concesión necesita autorización específica al momento. |
| L01 | Cupos de locales y trabajadores | Verificar frontera del plan vigente y rechazo sin efecto extra, invitación no consumida al faltar lugar y lectura consistente. Cobertura SQL local previa se conserva como local; un resultado remoto requiere caso QA apto real. |
| L02 | Vencimiento | Rechazar ampliación de locales/nuevos accesos sin retirar operaciones, lecturas o membresías actuales. No inventar suspensión o gracia. Prueba remota solo con fixture de vencimiento apta y autorizada. |
| L03 | Roles distintos de una misma identidad por negocio | Selección y rol reales coherentes, administración solo donde corresponde y aislamiento de datos/borradores. No usar un perfil global o la suscripción como permiso. |
| G01 | Corregir hallazgos reproducidos y acreditar su regresión | Parches mínimos con baseline, prueba focal y navegador si afecta interacción; no batería completa por rutina. |
| G02 | Auditar salida y conciliar pendientes | Cada fila tiene evidencia de su alcance; ningún efecto externo requerido se sustituye por mock/tipos o se omite para declarar completo. |

Los errores y reintentos ya probados se heredan por evidencia si el cambio no los afecta. No se exige demostrar todas las combinaciones posibles ni se agregan casos al Goal por una casilla global abierta. Una regresión directamente causada por un parche sí entra.

## Ejecución y ownership

Proyecto `C:/Desarrollo/automatizacion`, sin Git confirmado al iniciar. No editar SRV del cwd ni iniciar repositorio, stagear o limpiar WIP. Coordinador propietario de este Goal, documentación, evidencia y navegador; no nueva task ni delegación automática.

Fuentes iniciales: `apps/mobile/src/data/password-recovery.ts`, `src/ui/PasswordRecoveryScreen.tsx`, `src/ui/SupabaseAuthApp.tsx`, servicios/pantallas reales de equipo, suscripciones, locales y lector de membresías. Antes de cada parche, delimitar rutas propias y comprobar estado/hash actual; no asumir ownership de todo el conjunto.

Servidor8081 existente PID58340 y pestaña autenticada del usuario conservados. Usar pestañas/orígenes propios para cambios de sesión; no cerrar la sesión del usuario. Credenciales privadas existentes solo para acceso normal autorizado, nunca en chat, logs, capturas o documentos.

## Límites y dependencias humanas

- Lecturas QA, análisis, correcciones locales y pruebas aisladas reversibles entran en el pedido. No tocar datos personales del negocio ni adoptar registros ajenos.
- La cuenta de recuperación necesita un correo cuyo titular pueda consultar. Cambiar credenciales es una intervención humana: el titular introduce, confirma y envía la contraseña nueva; no la solicita el agente por chat.
- Antes de crear/ampliar accesos, conceder una membresía, modificar planes/vigencias/cupos o preparar datos remotos privilegiados, identificar entorno, actor, efecto y recuperación; solicitar la autorización específica vigente que corresponda. El Goal no la sustituye.
- Sin SQL/BD/Auth/configuración remotos por inferencia, claves de servidor en cliente, cuenta administrativa nueva, cobros (tampoco simulados), mensajes al cliente, notificaciones de negocio, publicación, librerías o animaciones.
- Correos de acceso controlados solo cuando exista destinatario y autorización concretos; nunca enviar en bucle ni a terceros.
- No usar fecha del equipo o JavaScript inyectado para simular vencimiento remoto. Si falta fixture, registrar dependencia exacta y avanzar en ejes independientes.
- Carreras entre conexiones PostgreSQL, distribución móvil, selector/PNG, pasarela y nuevas funcionalidades siguen fuera de este Goal; no ampliar V03 ni comercialización por asociación.
- La revisión con lector sigue cerrada por decisión del usuario.

## Criterios de salida

- [x] G00: matriz conciliada con fuentes actuales y cobertura previa sin duplicaciones; inventario QA real posterior en ESTADO.md, sin forzar estados.
- [x] A01: recuperación real con titular15/10: recepción del único correo autorizado, pantalla «Contraseña actualizada» confirmada expresamente por la persona antes de iniciar sesión y acceso privado posterior observado en navegador. Evidencia combinada humana/navegador, sin guardar código o contraseña ni repetir el flujo.
- [x] A02: invitaciones conciliadas; aceptación conectada08/10, identidad actual operadora activa15/10 y errores cliente/SQL de r10 conservados. Servicio/hash actual y guardas de aceptación cotejados, sin nueva concesión ni repetición. Rechazos remotos nuevos no certificados; no se incluyen por inferencia como una nueva batería.
- [x] L01: cupo real3locales/5trabajadores, crear/vincular rechazados sin efecto extra; sexta aceptación conserva invitación/perfil y misma intención se acepta una vez después de liberar un lugar ficticio; replay y conteos releídos. [Evidencia conectada](../.atl/goal-acceso-limites-20261015/CIERRE-REAL.md).
- [x] L02: plan vencido real rechaza ampliación y nuevo trabajador, mantiene membresías/lecturas; recepción y diagnóstico guardados como operador y releídos version2 con plan aún vencido.
- [x] L03: misma identidad owner/operator en negocios reales; menú y cuatro rechazos administrativos coherentes. Trabajo solo en su local y dos borradores separados recuperados/discardados desde UI.
- [x] G01: H01/H02/H03 corregidos/verificados, fuentes vigentes y pruebas focales previas conservadas. Nuevo ciclo sin defecto productivo reproducido; fallos de harness documentados/corregidos sin alterar producto.
- [x] G02: [auditoría final](../.atl/goal-acceso-limites-20261015/CIERRE-REAL.md), ledger/capturas/efectos conectados y pendientes conciliados; cierre confirmado por herramienta, no por apariencia/tipos.

Si falta un efecto requerido, el Goal no está completo. Registrar la dependencia y avanzar donde sea seguro; aplicar el estado bloqueado solo según el protocolo de Goal tras tres turnos consecutivos con el mismo impedimento y sin progreso significativo posible. No pausar sin pedido humano.
