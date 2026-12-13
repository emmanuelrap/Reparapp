import { useImperativeHandle, useRef, type ComponentProps, type Ref } from 'react';
import { Platform, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { layout, shape, spacing } from '../theme';

// Paper Button puts extra state on its surface, not its interactive node.
// Keep selection on the actual touch/keyboard target instead.
export function SelectionButton({ label, selected, disabled = false, compact = false, accessibilityLabel = label, icon, onPress, buttonRef }:
  { label: string; selected: boolean; disabled?: boolean; compact?: boolean; accessibilityLabel?: string;
    icon?: ComponentProps<typeof Icon>['source']; onPress: () => void; buttonRef?: Ref<{ focus: () => void }> }) {
  const theme = useTheme();
  const target = useRef<View>(null);
  useImperativeHandle(buttonRef, () => ({ focus: () => target.current?.focus() }), []);
  const foreground = disabled ? theme.colors.onSurfaceDisabled : selected ? theme.colors.onSecondaryContainer : theme.colors.primary;
  return <TouchableRipple accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled}
    accessibilityState={{ selected, disabled }} {...(Platform.OS === 'web' ? { 'aria-pressed': selected, 'aria-disabled': disabled } : {})}
    ref={target} onPress={onPress} style={{ maxWidth: '100%', flexShrink: 1, borderRadius: shape.control,
      overflow: 'hidden', backgroundColor: selected ? theme.colors.secondaryContainer : 'transparent' }}>
    <View style={{ minHeight: layout.touchTarget, paddingHorizontal: compact ? spacing.compact : spacing.md, paddingVertical: spacing.sm,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
      {icon ? <Icon source={icon} size={18} color={foreground} /> : null}
      <Text variant="labelLarge" style={{ color: foreground, flexShrink: 1 }}>{label}</Text>
    </View>
  </TouchableRipple>;
}
