# Validar el proceso real del taller

**Objetivo:** recoger lo que el operador hace y las condiciones que realmente utiliza, sin pedirle decisiones técnicas.  
**Estado:** aclaraciones del usuario incorporadas al alcance; faltan valores concretos y casos de ejemplo. No se ha observado el proceso directamente.  
**Fecha:** 2026-10-02.  
**Fuente de requisitos:** [Alcance funcional V1](product-scope.md). Esta guía recoge evidencia; no sustituye sus reglas ni aprueba funciones nuevas.

## Empezar por lo mínimo

1. Completar lo que falta en los siete puntos de la siguiente tabla con el operador; no volver a preguntar reglas ya definidas en el alcance.
2. Describir los tres casos de ejemplo al final usando datos ficticios o anonimizados.
3. Marcar lo desconocido como **por confirmar**; después contrastarlo con comprobantes o condiciones del proveedor.
4. Llevar lo confirmado al diseño de flujos. No usar datos reales de clientes ni cuentas externas para esta revisión.

No hace falta llenar todo en una sesión. No publicar nombres, teléfonos, placas, números de serie o documentos reales en el repositorio, el chat o las demostraciones.

## 1. Siete puntos para comprobar con el operador

| Punto | Información todavía por recoger | Evidencia disponible |
| --- | --- | --- |
| Recepción | Ejemplos de motivos de ingreso, identificación textual que reconoce mejor y foto identificativa de ejemplo. | Recorrido explicado o ejemplo anonimizado. |
| Servicios | Lista de servicios frecuentes, precios orientativos y materiales incluidos; valores para sus plantillas. | Ejemplo habitual. |
| Refacciones | Tiendas habituales, datos de piezas/herramientas que conserva y comprobantes que puede fotografiar. | Comprobante anonimizado o descripción. |
| Garantía del servicio | Duración concreta, cobertura y texto de condiciones de cada servicio; valores predeterminados que desea reutilizar. | Condiciones que el taller comunica actualmente. |
| Garantía del componente | Tienda concreta, condiciones/duración, comprobante de compra y evidencia necesaria para solicitarla. | Condiciones de la tienda aplicables a la adquisición. |
| Pagos y regreso del cliente | Ejemplo con/sin anticipo, cambios de precio, cancelaciones y modo de revisar una falla posterior. | Caso explicado, sin datos personales. |
| Uso del celular | Conectividad, comodidad con fotos, selección visual y mensajes de avance con imagen. Horarios laborales no se recogen para V1. | Prueba breve del futuro esquema de pantallas y de compartir archivos. |

Estados para la revisión de información: **confirmado**, **por confirmar** o **no aplica a este caso**. Que no se encuentre un comprobante o no se conozca una condición no demuestra ausencia de garantía.

## 2. Ficha de condiciones de garantía

Completar una ficha por servicio habitual o artículo adquirido de ejemplo. Las reglas ya acordadas están en la sección 4 del alcance; aquí se recogen valores y evidencia, no se redefine quién ofrece cada garantía. No aplicar a todas las piezas las condiciones de una única tienda.

| Dato real | Respuesta |
| --- | --- |
| Servicio o componente de ejemplo | Por completar |
| Tienda concreta cuando sea un artículo adquirido | Por completar / no aplica a este caso |
| Qué cubre y qué condiciones comunica | Por completar |
| Duración y unidad, cuando existan | Por completar |
| Límite de uso, cuando exista | Por completar |
| Cómo se combinan tiempo/uso, si hay ambos | Por completar |
| Comprobante que respalda la fecha de compra, si es un artículo | Por completar / no aplica a este caso |
| Fechas disponibles: compra, instalación, entrega, inicio | Por completar |
| Lectura de referencia y cómo conoce la lectura actual | Por completar / no aplica a este caso |
| Documentos o evidencias solicitados | Por completar |
| Forma real de presentar una solicitud | Por completar |
| Fuente revisada y fecha de confirmación | Por completar |

La app registrará lo confirmado. Esta ficha no define condiciones comerciales ni determina por sí sola si se acepta una reclamación.

## 3. Casos de ejemplo

### Caso A. Trabajo habitual que terminó bien

- Describir lo recibido y lo realizado.
- Indicar qué información conoce al recibir y qué añade después.
- Explicar piezas utilizadas y si están incluidas en el precio del servicio.
- Describir anticipo/pagos, aviso al cliente y entrega.
- Incluir un ejemplo sin anticipo y un mensaje de avance antes de terminar.
- Anotar qué tuvo que recordar, buscar o preguntar nuevamente.

### Caso B. Trabajo con un componente con garantía

- Identificar la pieza de forma ficticia y quién la proporcionó.
- Identificar la tienda, la plantilla utilizada y las condiciones concretas que se copiaron a la adquisición.
- Explicar qué datos y comprobantes conserva.
- Completar la ficha de condiciones anterior separando servicio y componente.
- Indicar qué datos faltan y dónde los confirmaría.

### Caso C. Cliente que regresó por una falla

- Describir el problema reportado y cómo localizó el trabajo original.
- Explicar qué comprobó antes de decidir cómo atenderlo.
- Indicar si revisó servicio, componente o ambos.
- Describir solución, posible sustitución y movimientos de dinero, si los hubo.
- Anotar qué evidencia o recordatorio le habría ahorrado búsquedas.

## 4. Decisiones de uso que conviene observar

- Qué identifica mejor un trabajo en la lista cuando hay clientes o vehículos parecidos.
- Si la miniatura del vehículo permite reconocerlo sin depender únicamente de nombre o fecha.
- Qué campos puede omitir sin dificultar después la búsqueda o la garantía.
- Qué pendientes quiere ver primero y cuáles generarían ruido.
- En qué momentos falla la conexión y si necesita completar capturas sin red.
- Si trabaja desde un solo teléfono o también utiliza otro dispositivo/persona.
- Qué información permite compartir con el cliente y qué necesita mantener interna.

No concluir que necesita sincronización offline, inventario completo o varios operadores solo por una respuesta aislada; llevar la necesidad observada a la revisión del alcance.

## 5. Resultado esperado de esta revisión

- [ ] Tres recorridos entendibles, sin datos personales reales.
- [ ] Datos mínimos de recepción y búsqueda identificados.
- [ ] Condiciones de garantías confirmadas o faltantes claramente marcados.
- [ ] Ejemplo de precio, anticipo y saldo sin duplicar materiales incluidos.
- [ ] Pendientes útiles y dificultades de conectividad identificados.

Con esto se puede cerrar el recorrido funcional y preparar escenarios de prueba. El diseño de tablas, permisos, redondeos y automatizaciones corresponde al desarrollador; las condiciones comerciales y datos observados provienen del taller y sus proveedores.
