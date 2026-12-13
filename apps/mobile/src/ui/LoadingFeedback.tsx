import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, ProgressBar, Text, useTheme } from 'react-native-paper';
import { spacing } from '../theme';
import { useReducedMotion } from './useReducedMotion';

// Decorative inside a named busy control/status; never another focus target.
export function LoadingGlyph({ size = 24, color }: { size?: number; color?: string }) {
  const theme = useTheme(), reduced = useReducedMotion();
  const tint = color ?? theme.colors.primary;
  return <View accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {reduced ? <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: size / 10,
      borderColor: tint, borderTopColor: 'transparent' }} /> : <ActivityIndicator size={size} color={tint} />}
  </View>;
}

export function LoadingIndicator({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityState={{ busy: true }} aria-busy accessibilityLiveRegion="polite" style={[feedback.loading, style]}>
    <LoadingGlyph />
    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, flexShrink: 1 }}>{label}</Text>
  </View>;
}

// Determinate progress uses only the caller's real measurement, not a timer.
export function ProcessProgress({ progress, label }: { progress: number; label: string }) {
  const reduced = useReducedMotion(), theme = useTheme();
  return <View style={feedback.progress}><ProgressBar progress={progress} accessibilityLabel={label} aria-busy
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}
    theme={{ animation: { scale: reduced ? 0 : theme.animation.scale } }} /></View>;
}

const feedback = StyleSheet.create({
  progress: { height: spacing.xs },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.compact,
    paddingVertical: spacing.compact, maxWidth: '100%' },
});
