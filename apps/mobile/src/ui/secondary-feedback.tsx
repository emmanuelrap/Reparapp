import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { shape, spacing } from '../theme';

// These are read-only labels, not buttons or evidence of a successful operation.
export function StateLabel({ label, icon = 'information-outline', colors }: {
  label: string; icon?: string; colors?: { background: string; foreground: string };
}) {
  const theme = useTheme();
  const foreground = colors?.foreground ?? theme.colors.onSecondaryContainer;
  return <View accessible accessibilityRole="text" accessibilityLabel={label}
    style={[feedback.label, { backgroundColor: colors?.background ?? theme.colors.secondaryContainer }]}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={feedback.dot}>
      <Icon source={icon} size={16} color={foreground} />
    </View>
    <Text variant="labelLarge" style={[feedback.text, { color: foreground }]}>{label}</Text>
  </View>;
}

export function InfoHint({ children }: { children: string }) {
  const theme = useTheme();
  return <View style={feedback.hint}>
    <Icon source="information-outline" size={20} color={theme.colors.onSurfaceVariant} />
    <Text variant="bodySmall" style={[feedback.text, { color: theme.colors.onSurfaceVariant }]}>{children}</Text>
  </View>;
}

const feedback = StyleSheet.create({
  label: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 6,
    borderRadius: shape.pill, paddingVertical: 6, paddingHorizontal: spacing.compact - 2 },
  dot: { alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flexShrink: 1, lineHeight: 18 },
});
