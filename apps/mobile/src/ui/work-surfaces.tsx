import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { motion, shape, spacing } from '../theme';
import { useReducedMotion } from './useReducedMotion';

// A quiet boundary for a group of related controls or a record, with a barely
// visible lift so cards read as surfaces without competing with content.
export function WorkSurface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[visual.surface, visual.lift, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }, style]}>{children}</View>;
}

export function WorkMasthead({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return <WorkSurface style={[visual.masthead, { backgroundColor: colors.primaryContainer, borderColor: colors.primaryContainer }]}>
    <View style={[visual.eyebrowBar, { backgroundColor: colors.primary }]} />
    <Text variant="labelMedium" style={[visual.eyebrow, { color: colors.onPrimaryContainer }]}>{label}</Text>
    {children}
  </WorkSurface>;
}

// Separates the main form decision from fields without pinning or moving keyboard focus.
export function WorkFormActions({ children, embedded = false }: { children: ReactNode; embedded?: boolean }) {
  const { colors } = useTheme();
  if (embedded) return <View style={[visual.actions, visual.embeddedActions, { borderColor: colors.outlineVariant }]}>{children}</View>;
  return <WorkSurface style={visual.actions}>{children}</WorkSurface>;
}

// Entrada de una sección o tarjeta: opacidad y 8 px, nunca retrasa el foco.
export function WorkReveal({ children, active = true, delay = 0, style }: {
  children: ReactNode; active?: boolean; delay?: number; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active || reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const reveal = Animated.timing(progress, {
      toValue: 1, duration: motion.sectionRevealMs, delay: Math.max(0, delay),
      easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [active, delay, progress, reduced]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [motion.sectionRevealDistance, 0] });
  return <Animated.View style={[style, reduced ? null : {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.sectionRevealOpacity, 1] }), transform: [{ translateY }],
  }]}>{children}</Animated.View>;
}

const visual = StyleSheet.create({
  masthead: { padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
  eyebrowBar: { width: 36, height: 3, borderRadius: shape.pill },
  eyebrow: { letterSpacing: 1.2, fontWeight: '700' },
  actions: { gap: spacing.xs },
  embeddedActions: { borderTopWidth: 1, paddingTop: spacing.compact },
  surface: { borderRadius: shape.surface, borderWidth: 1, padding: spacing.compact, minWidth: 0 },
  lift: Platform.select({
    web: { boxShadow: '0 1px 2px rgba(15,35,31,0.05)' } as ViewStyle,
    default: { elevation: 1, shadowColor: '#0F231F', shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  }) as ViewStyle,
});
