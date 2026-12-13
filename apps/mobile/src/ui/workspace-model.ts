export const detailSections = [
  { key: 'work', label: 'Trabajo', icon: 'wrench-outline' },
  { key: 'payments', label: 'Cobros', icon: 'cash-multiple' },
  { key: 'media', label: 'Archivos', icon: 'image-outline' },
  { key: 'warranty', label: 'Garantías', icon: 'shield-check-outline' },
  { key: 'record', label: 'Ficha', icon: 'clipboard-text-outline' },
] as const;
export type DetailSection = typeof detailSections[number]['key'];
