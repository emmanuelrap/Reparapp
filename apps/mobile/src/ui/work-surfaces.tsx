import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { motion, shape, spacing } from '../theme';
import { useReducedMotion } from './useReducedMotion';

// A quiet boundary for a group of related controls or a record, without elevation.
export function WorkSurface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[visual.surface, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }, style]}>{children}</View>;
}

export function WorkMasthead({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return <WorkSurface style={[visual.masthead,{ backgroundColor: colors.primaryContainer, borderColor: colors.primaryContainer }]}>
    <Text variant="labelMedium" style={[visual.eyebrow,{color: colors.onPrimaryContainer}]}>{label}</Text>
    {children}
  </WorkSurface>;
}

// Separates the main form decision from fields without pinning or moving keyboard focus.
export function WorkFormActions({ children, embedded = false }: { children: ReactNode; embedded?: boolean }) {
  const { colors } = useTheme();
  if (embedded) return <View style={[visual.actions, visual.embeddedActions, { borderColor: colors.outlineVariant }]}>{children}</View>;
  return <WorkSurface style={visual.actions}>{children}</WorkSurface>;
}

// Only a section reveal: keep children mounted, never delay focus or animate layout.
export function WorkReveal({ children, active = true, style }: { children: ReactNode; active?: boolean; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active || reduced) { progress.setValue(1); return; }
    progress.setValue(motion.sectionRevealOpacity);
    const reveal = Animated.timing(progress, {
      toValue: 1, duration: motion.sectionRevealMs, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [active, progress, reduced]);
  return <Animated.View style={[style, { opacity: reduced ? 1 : progress }]}>{children}</Animated.View>;
}

const visual = StyleSheet.create({
  masthead: { padding: spacing.lg, gap: spacing.md },
  eyebrow: { letterSpacing: 1.2, fontWeight: '700' },
  actions: { gap: spacing.xs },
  embeddedActions: { borderTopWidth: 1, paddingTop: spacing.compact },
  surface: { borderRadius: shape.surface, borderWidth: 1, padding: spacing.compact, minWidth: 0 },
});
