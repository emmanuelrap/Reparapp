// Guía de uso que abre el botón de ayuda. Solo describe lo que la app ya hace,
// con los nombres que se ven en pantalla.
export type HelpTopic = { key: string; icon: string; title: string; summary: string; steps: string[] };

export const helpTopics: HelpTopic[] = [
  { key: 'start', icon: 'home-outline', title: 'Inicio y trabajos', summary: 'Dónde ver lo pendiente del taller.',
    steps: [
      'En Inicio ves cuántos trabajos hay por estado. Toca un número para ver esos trabajos.',
      'En Trabajos puedes buscar por cliente, vehículo o equipo, y filtrar por estado.',
      'Toca Ver detalle en un trabajo para abrirlo.',
    ] },
  { key: 'receive', icon: 'clipboard-text-outline', title: 'Recibir un trabajo', summary: 'Registrar lo que llega al taller.',
    steps: [
      'Toca Nuevo trabajo.',
      'Paso 1: elige un cliente guardado o escribe uno nuevo.',
      'Paso 2: elige su vehículo o equipo, o registra uno nuevo.',
      'Paso 3: escribe el motivo y agrega los servicios del catálogo.',
      'Guarda. Si se va la señal, el borrador se queda en el teléfono para reintentar.',
    ] },
  { key: 'follow', icon: 'progress-wrench', title: 'Seguimiento', summary: 'Mover el trabajo de Recibido a Entregado.',
    steps: [
      'Abre el trabajo. Arriba está Estado y entrega.',
      'Los estados son Recibido, En proceso, Detenido, Terminado, Entregado y Cancelado.',
      'Cambia el estado y, si quieres, la fecha estimada de entrega, y guarda.',
      'En la pestaña Trabajo registras el diagnóstico, los servicios hechos y las refacciones.',
    ] },
  { key: 'money', icon: 'cash-multiple', title: 'Cobros', summary: 'Presupuestos, anticipos y saldo.',
    steps: [
      'En la pestaña Cobros del trabajo arma el presupuesto.',
      'En Pagos y anticipos registra cada pago que te dé el cliente.',
      'La app calcula el saldo pendiente. Si un pago se registró mal, se anula, no se borra.',
    ] },
  { key: 'files', icon: 'camera-outline', title: 'Fotos y videos', summary: 'Evidencia de cómo llegó y cómo se entrega.',
    steps: [
      'En la pestaña Archivos toca Agregar foto o Agregar video.',
      'Elige si es de recepción, de avance o para identificar lo recibido.',
      'Las fotos se reducen antes de subirlas. Caben 20 fotos y videos por trabajo, y videos de hasta 30 segundos.',
    ] },
  { key: 'warranty', icon: 'shield-check-outline', title: 'Garantías', summary: 'Registrar la garantía y atender reclamaciones.',
    steps: [
      'En la pestaña Garantías registra la garantía al entregar.',
      'Si el cliente regresa, registra la reclamación y lo que hiciste para atenderla.',
    ] },
  { key: 'customer', icon: 'whatsapp', title: 'Avisos al cliente', summary: 'Avisarle cómo va su trabajo.',
    steps: [
      'En el trabajo toca Mensaje al cliente y elige una plantilla.',
      'Revisa el texto y compártelo por WhatsApp.',
      'En la pestaña Archivos, Seguimiento privado del cliente te da un enlace para que él consulte su trabajo.',
    ] },
  { key: 'records', icon: 'card-account-details-outline', title: 'Clientes y equipos', summary: 'Fichas e historial.',
    steps: [
      'En Clientes y equipos encuentras cada ficha con sus vehículos o equipos.',
      'Desde una ficha ves el historial de trabajos.',
    ] },
  { key: 'admin', icon: 'cog-outline', title: 'Administrar el negocio', summary: 'Solo para el propietario.',
    steps: [
      'Catálogo de servicios, Tiendas y Refacciones guardan lo que usas seguido.',
      'En Equipo del negocio invitas trabajadores con un enlace.',
      'En Ajustes del negocio pones teléfono, dirección y las plantillas de mensajes.',
      'En Mis locales y Mi suscripción ves tus talleres y tu plan.',
    ] },
];
