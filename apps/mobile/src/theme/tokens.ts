// Product A: light only. Print/export layouts have a separate fixed contract.
// Dirección «Taller moderno»: azul de trabajo para acciones y selección, barra
// de navegación tinta para enmarcar, naranja para lo que requiere atención.
// El color comunica estado, no solo decora; cada estado lleva texto e icono.
export const colors = {
  primary: '#1D4ED8', onPrimary: '#FFFFFF', primaryContainer: '#E0E9FF', onPrimaryContainer: '#1E3A8A',
  secondary: '#334155', onSecondary: '#FFFFFF', secondaryContainer: '#E2E8F0', onSecondaryContainer: '#1E293B',
  background: '#EEF2F7', surface: '#FFFFFF', surfaceVariant: '#F1F5F9',
  text: '#0F172A', muted: '#475569', outline: '#64748B', divider: '#E2E8F0',
  error: '#B42318', errorContainer: '#FEE4E2', onErrorContainer: '#7A1A14',
  inverseSurface: '#0F172A', inverseOnSurface: '#F1F5F9', inversePrimary: '#A5BFFF',
  accent: '#C2410C', onAccent: '#FFFFFF', accentContainer: '#FFEDD5',
  header: '#0F172A', onHeader: '#FFFFFF',
  elevation: { level0: 'transparent', level1: '#F8FAFC', level2: '#F1F5F9', level3: '#EAF0F7', level4: '#E6ECF5', level5: '#E1E8F2' },
} as const;
export const spacing = { xxs: 2, xs: 4, sm: 8, compact: 12, md: 16, lg: 24, xl: 32 } as const;
export const shape = { control: 12, surface: 16, hero: 24, pill: 999 } as const;
export const layout = { contentWidth: 720, workspaceWidth: 1040, dialogWidth: 560, menuHeight: 420, touchTarget: 48 } as const;
export const motion = {
  // Entrada de secciones y tarjetas: corta, con un desplazamiento mínimo.
  sectionRevealMs: 260, sectionRevealOpacity: 0, sectionRevealDistance: 8, staggerMs: 40,
  // Retroalimentación al pulsar: nunca retrasa la acción.
  pressScale: 0.98, pressMs: 120,
  hoverLift: 2, hoverMs: 180,
} as const;
export const typography = {
  headlineSmall: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  titleLarge: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  titleMedium: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  bodyLarge: { fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontSize: 16, lineHeight: 24 },
  bodySmall: { fontSize: 14, lineHeight: 20 },
  navigationTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  labelLarge: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
} as const;
export const jobStatusStyle = {
  new: { background: '#F1F5F9', foreground: '#334155', icon: 'clipboard-outline' },
  in_progress: { background: '#DBEAFE', foreground: '#1E40AF', icon: 'wrench-outline' },
  blocked: { background: '#FFEDD5', foreground: '#9A3412', icon: 'pause-circle-outline' },
  completed: { background: '#DCFCE7', foreground: '#166534', icon: 'check-circle-outline' },
  delivered: { background: '#CCFBF1', foreground: '#115E59', icon: 'package-variant-closed-check' },
  cancelled: { background: '#F3F4F6', foreground: '#4B5563', icon: 'close-circle-outline' },
} as const;
// Sombra suave común: separa superficies blancas del fondo sin bordes pesados.
export const depth = {
  web: '0 1px 2px rgba(15,23,42,0.06), 0 4px 14px rgba(15,23,42,0.06)',
  native: { elevation: 2, shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
} as const;
