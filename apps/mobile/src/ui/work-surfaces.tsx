import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { depth, motion, shape, spacing } from '../theme';
import { useReducedMotion } from './useReducedMotion';

// A quiet boundary for a group of related controls or a record: a hairline and
// a soft shadow so white cards read as surfaces without heavy outlines.
export function WorkSurface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[visual.surface, visual.lift, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }, style]}>{children}</View>;
}

export function WorkMasthead({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return <WorkSurface style={[visual.masthead, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
    <View style={[visual.eyebrowBar, { backgroundColor: colors.primary }]} />
    <View style={visual.eyebrowRow}><View style={[visual.eyebrowDot, { backgroundColor: colors.primary }]} />
      <Text variant="labelMedium" style={[visual.eyebrow, { color: colors.primary }]}>{label}</Text></View>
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

// Pulsación: escala breve al tocar una tarjeta o métrica. Nunca retrasa la acción
// y se omite con «reducir movimiento». El hijo recibe los manejadores del toque.
export function PressScale({ children, style }: {
  children: (press: { onPressIn: () => void; onPressOut: () => void }) => ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number) => () => {
    if (reduced) return;
    Animated.timing(scale, { toValue: value, duration: motion.pressMs, easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false }).start();
  };
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children({ onPressIn: to(motion.pressScale), onPressOut: to(1) })}</Animated.View>;
}

const visual = StyleSheet.create({
  masthead: { padding: spacing.lg, paddingTop: spacing.lg + 4, gap: spacing.md, overflow: 'hidden', borderRadius: shape.hero },
  eyebrowBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  eyebrowDot: { width: 8, height: 8, borderRadius: shape.pill },
  eyebrow: { letterSpacing: 1.2, fontWeight: '700' },
  actions: { gap: spacing.xs },
  embeddedActions: { borderTopWidth: 1, paddingTop: spacing.compact },
  surface: { borderRadius: shape.surface, borderWidth: 1, padding: spacing.md, minWidth: 0 },
  lift: Platform.select({
    web: { boxShadow: depth.web } as ViewStyle,
    default: depth.native,
  }) as ViewStyle,
});
