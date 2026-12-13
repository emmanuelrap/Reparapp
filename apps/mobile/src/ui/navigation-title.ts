export function workshopDocumentTitle(options?: { title?: unknown }): string {
  return typeof options?.title === 'string' && options.title.trim() ? options.title : 'Acceso al taller';
}
