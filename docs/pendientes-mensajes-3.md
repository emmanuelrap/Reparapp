# Pendientes: Avisos y mensajes — parte 3

[← Volver al índice de pendientes](pendientes.md). Se conservan las casillas y salvedades; los bloques que abarcan varios módulos permanecen juntos.

## Pendientes concretos al detener esta ejecución

- [ ] Concurrencia local de aviso de terminación: reproducida aceptación simultánea de dos reconocimientos en instancias distintas; corregida con cola compartida dentro del mismo runtime. Cinco pruebas focales y tipos app/pruebas aprobados con servicio ficticio, sin compartir contenido ni enviar mensajes. Pendientes procesos independientes y dispositivo nativo.
  - [x] Intención de aviso vacía y corrupta: se reproducía que se interpretaba como ausente, permitiendo sustituirla o eliminarla. Ahora lectura, nueva decisión y liberación la rechazan y conservan; un caso nuevo, 14 pruebas focales y tipos aprobados con almacenamiento y servicio ficticios. La pantalla montada en Edge aislado mostró el error y mantuvo el bloqueo y valor al reintentar; la consulta del aviso fue sustituida en el montaje. No se reconocieron avisos remotos ni se probó dispositivo nativo.

- [ ] Preparación y concurrencia local de avisos: reproducidos intento persistido pero no mostrado y aceptación simultánea de claves distintas. La preparación recupera la intención o mantiene la misma clave; la cola es compartida dentro del mismo runtime. Veinte pruebas focales y tipos app/pruebas aprobaron; se actualizó una guardia estructural de suscripción afectada por su recuperación. Sin enviar notificaciones; pendientes procesos independientes y dispositivo nativo.
  - [x] Reintento local de aviso: `commitAttentionChange` y `AttentionJournal` reales con almacenamiento y servicio ficticios conservan la intención exacta, envían una vez al servicio simulado y limpian tras respuesta. Sin notificaciones reales, pantalla montada ni dispositivo nativo.

- [ ] Mensajes/seguimiento: no adoptar borradores ajenos ni generar enlaces para cerrar una prueba visual; requieren recorrido aislado y autorizado.

La lista conserva las salvedades de D02–D07; no certifica ausencia global de problemas ni funcionalidad integral. Errores y aceptación de invitaciones conservan límites de entrega/código/cambio reales;320 sigue pendiente. Paginación UI real cerrada por el corte del13/10; no reabrirla por salvedades históricas de r7.
## Próximas revisiones del Goal

- [x] Avisos: encabezado compartido, estado vacío320/768 y regreso a Inicio sin guardar. [Bloque71](../.atl/design-professional-goal-20261008/RESULTADOS.md). Sin avisos disponibles para comprobar Abrir trabajo/atender/paginación.


### Concurrencia local del borrador de equipo

- [x] Aviso de conflicto de equipo al guardar: el callback distingue un estado cambiado de un fallo incierto, tanto antes de enviar como después de recibir una respuesta simulada; pide revisar el estado sin ordenar reintentar a ciegas y conserva la copia local. Dos regresiones nuevas, cuatro adyacentes y tipos aprobaron; sin invitaciones ni accesos reales.
### Capturas normales de conceptos editados

- [x] Aviso de reclamación tras cambio de identidad: en navegador integrado, una pantalla montada con servicio y diario reales y datos ficticios mostró el aviso, conservó el concepto y la falla, bloqueó una nueva captura y ofreció «Reintentar guardado». Sin conexión externa ni reclamación real; servidor temporal detenido. La prueba no simuló el retorno de identidad ni acreditó recuperación completa.
- [x] Aviso y foco al guardar una versión de presupuesto: en pantalla ficticia montada, el cambio de identidad conservó el concepto seleccionado y mostró el intento pendiente; se corrigió el foco que quedaba en el documento, y Tab pasó del aviso a «Reintentar guardado». Veintinueve pruebas focales y tipos aprobaron; sin presupuestos remotos.
  - [x] Aviso de sesión en región compacta de 320 px CSS: el texto y el botón quedaron dentro del contenedor sin desplazamiento horizontal; el botón midió 48 px de alto. Maqueta con respuesta ficticia, no viewport móvil completo ni dispositivo nativo.
