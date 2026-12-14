// Product A: light only. Print/export layouts have a separate fixed contract.
// Verde del taller como color principal, azul para "en proceso" y ámbar para
// lo que requiere atención: el color comunica estado, no solo decora.
export const colors = {
  primary: '#0B5D52', onPrimary: '#FFFFFF', primaryContainer: '#E2F0EB', onPrimaryContainer: '#123E42',
  secondary: '#3C5750', onSecondary: '#FFFFFF', secondaryContainer: '#E5EEEE', onSecondaryContainer: '#263D40',
  background: '#F3F6F4', surface: '#FFFFFF', surfaceVariant: '#E8EFEC',
  text: '#0F231F', muted: '#4F645E', outline: '#6B817B', divider: '#DDE6E2',
  error: '#B3261E', errorContainer: '#FDE8EA', onErrorContainer: '#7D1520',
  inverseSurface: '#0F231F', inverseOnSurface: '#F3F6F4', inversePrimary: '#9DD5D7',
  accent: '#8A5A0F', onAccent: '#FFFFFF', accentContainer: '#FDF1DC',
  elevation: { level0: 'transparent', level1: '#F9FCFA', level2: '#F1F6F3', level3: '#E9F1ED', level4: '#E3EDE8', level5: '#DDE9E3' },
} as const;
export const spacing = { xxs: 2, xs: 4, sm: 8, compact: 12, md: 16, lg: 24, xl: 32 } as const;
export const shape = { control: 8, surface: 12, hero: 20, pill: 999 } as const;
export const layout = { contentWidth: 720, workspaceWidth: 1040, dialogWidth: 560, menuHeight: 420, touchTarget: 48 } as const;
export const motion = {
  // Entrada de secciones y tarjetas: corta, con un desplazamiento mínimo.
  sectionRevealMs: 260, sectionRevealOpacity: 0, sectionRevealDistance: 8, staggerMs: 40,
  // Retroalimentación al pulsar: nunca retrasa la acción.
  pressScale: 0.98, pressMs: 120,
  hoverLift: 2, hoverMs: 180,
} as const;
export const typography = {
  headlineSmall: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  titleLarge: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  titleMedium: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  bodyLarge: { fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontSize: 16, lineHeight: 24 },
  bodySmall: { fontSize: 14, lineHeight: 20 },
  navigationTitle: { fontSize: 18, fontWeight: '700' },
  labelLarge: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
} as const;
export const jobStatusStyle = {
  new: { background: '#EFF2F1', foreground: '#455A54', icon: 'clipboard-outline' },
  in_progress: { background: '#E8F0FE', foreground: '#1E5BC6', icon: 'wrench-outline' },
  blocked: { background: '#FDF1DC', foreground: '#7A4E0C', icon: 'pause-circle-outline' },
  completed: { background: '#E3F4EC', foreground: '#166E48', icon: 'check-circle-outline' },
  delivered: { background: '#DDEFEF', foreground: '#14565B', icon: 'package-variant-closed-check' },
  cancelled: { background: '#EDF0F1', foreground: '#4D6065', icon: 'close-circle-outline' },
} as const;
