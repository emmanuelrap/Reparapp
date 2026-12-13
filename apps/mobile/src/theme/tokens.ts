// Product A: light only. Print/export layouts have a separate fixed contract.
export const colors = {
  primary: '#0B575C', onPrimary: '#FFFFFF', primaryContainer: '#E1F2EC', onPrimaryContainer: '#123E42',
  secondary: '#465D60', onSecondary: '#FFFFFF', secondaryContainer: '#E5EEEE', onSecondaryContainer: '#263D40',
  background: '#F4F6F6', surface: '#FFFFFF', surfaceVariant: '#E9EEEE',
  text: '#17232C', muted: '#4D6065', outline: '#708388', divider: '#D4DFE0',
  error: '#AF2934', errorContainer: '#FDE8EA', onErrorContainer: '#7D1520',
  inverseSurface: '#263A3E', inverseOnSurface: '#F4F6F6', inversePrimary: '#9DD5D7',
  elevation: { level0: 'transparent', level1: '#F7FAFA', level2: '#EFF5F5', level3: '#E8F1F1', level4: '#E3EEEE', level5: '#DEEBEB' },
} as const;
export const spacing = { xs: 4, sm: 8, compact: 12, md: 16, lg: 24, xl: 32 } as const;
export const shape = { control: 8, surface: 12 } as const;
export const layout = { contentWidth: 720, workspaceWidth: 1040, dialogWidth: 560, menuHeight: 420, touchTarget: 48 } as const;
export const motion = { sectionRevealMs: 150, sectionRevealOpacity: 0.94 } as const;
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
  new: { background: '#E7EEF3', foreground: '#365669', icon: 'clipboard-outline' },
  in_progress: { background: '#E5EFFA', foreground: '#205C97', icon: 'wrench-outline' },
  blocked: { background: '#FDE8EA', foreground: '#9D2631', icon: 'pause-circle-outline' },
  completed: { background: '#E2F2E9', foreground: '#216344', icon: 'check-circle-outline' },
  delivered: { background: '#DDEFEF', foreground: '#14565B', icon: 'package-variant-closed-check' },
  cancelled: { background: '#EDF0F1', foreground: '#4D6065', icon: 'close-circle-outline' },
} as const;
