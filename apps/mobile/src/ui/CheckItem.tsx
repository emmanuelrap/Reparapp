import type { ComponentProps, KeyboardEvent } from 'react';
import { Platform, View } from 'react-native';
import { Checkbox, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { layout, spacing } from '../theme';
import { longTextWrap } from './text-wrap';

type Props = Pick<ComponentProps<typeof Checkbox.Item>,
  'label' | 'status' | 'disabled' | 'onPress' | 'accessibilityLabel' | 'style'>;

// Paper remains the native control. Web needs explicit ARIA state and one focus target.
export function CheckItem({ label, status, disabled, onPress, accessibilityLabel = label, style }: Props) {
  const theme = useTheme();
  if (Platform.OS !== 'web') return <Checkbox.Item {...{ label, status, disabled, onPress, accessibilityLabel, style }} />;
  // RN Web handles Enter, but Space only activates button roles in this version.
  const keyboardProps = { onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    if (!disabled && !event.repeat) event.currentTarget.click();
  } };
  return <TouchableRipple {...keyboardProps} role="checkbox" aria-label={accessibilityLabel}
    aria-checked={status === 'indeterminate' ? 'mixed' : status === 'checked'}
    disabled={disabled} onPress={onPress}>
    <View style={[{ flexDirection: 'row', alignItems: 'center', minHeight: layout.touchTarget,
      paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm }, style]}>
      <Text variant="bodyLarge" style={[{ flex: 1, minWidth: 0, color: disabled ? theme.colors.onSurfaceDisabled : theme.colors.onSurface }, longTextWrap]}>{label}</Text>
      <View aria-hidden={true} pointerEvents="none">
        <Checkbox status={status} disabled={disabled} />
      </View>
    </View>
  </TouchableRipple>;
}
