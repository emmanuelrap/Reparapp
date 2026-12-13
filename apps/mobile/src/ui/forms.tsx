import { Children, isValidElement, useCallback, useEffect, useId, useImperativeHandle, useRef, type ComponentProps, type PropsWithChildren, type Ref } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Divider, HelperText, Icon, List, Text, TextInput, TouchableRipple, useTheme } from 'react-native-paper';
import { layout, shape, spacing } from '../theme';

// Shared readable feedback; validation and accessibility semantics stay with the owner.
export function FieldFeedback({ style, ...props }: Omit<ComponentProps<typeof HelperText>, 'maxFontSizeMultiplier'>) {
  const theme = useTheme();
  return <HelperText {...props} maxFontSizeMultiplier={0} style={[theme.fonts.bodySmall, style]} />;
}

// Validation stays with the owning domain; this wrapper only presents its result.
export function FieldInput({ message, helper, inputRef, validationAttempt, accessibilityHint, accessibilityLabel, label,
  'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }:
  Omit<ComponentProps<typeof TextInput>, 'ref'> & { message?: string; helper?: string; inputRef?: Ref<{ focus: () => void }>; validationAttempt?: number;
    'aria-describedby'?: string; 'aria-invalid'?: boolean | 'false' | 'true' | 'grammar' | 'spelling' }) {
  const theme = useTheme();
  // A scrolling web textarea must not paint its content behind a floating label.
  const separateLabel = Platform.OS === 'web' && !!props.multiline && typeof label === 'string';
  const input = useRef<{ focus: () => void } | null>(null);
  const fieldContainer = useRef<View>(null);
  useImperativeHandle(inputRef, () => ({ focus: () => input.current?.focus() }), []);
  const feedbackId = useId();
  const feedback = message || helper;
  const webFeedback = Platform.OS === 'web' ? {
    'aria-describedby': [describedBy, feedback ? feedbackId : undefined].filter(Boolean).join(' ') || undefined,
    'aria-invalid': !!message || !!props.error || invalid,
  } : {};
  const bindInput = useCallback((instance: { focus: () => void } | null) => { input.current = instance; }, []);
  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message, validationAttempt]);
  useEffect(() => {
    if (message && !props.disabled && props.editable !== false) {
      input.current?.focus();
      if (Platform.OS === 'web') {
        const element = fieldContainer.current as unknown;
        if (element instanceof HTMLElement) element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  }, [message, props.disabled, props.editable, validationAttempt]);
  return <View ref={fieldContainer} style={formStyles.field}>
    {separateLabel ? <Text variant="bodySmall" style={{ color: message || props.error ? theme.colors.error : theme.colors.onSurfaceVariant }}>{label}</Text> : null}
    <TextInput mode="outlined" {...props} {...webFeedback} ref={bindInput} label={separateLabel ? undefined : label}
      accessibilityLabel={accessibilityLabel ?? (typeof label === 'string' ? label : undefined)}
      accessibilityHint={message ? `${accessibilityHint ?? ''} ${message}`.trim() : accessibilityHint ?? helper}
      error={!!message || props.error} />
    {feedback ? <FieldFeedback nativeID={feedbackId} type={message ? 'error' : 'info'}
      style={formStyles.feedback}
      accessibilityRole={message ? 'alert' : undefined} accessibilityLiveRegion={message ? 'polite' : undefined}>
      {feedback}
    </FieldFeedback> : null}
  </View>;
}

// Intrinsic wrapping follows the available form width, not the device name.
export function FormFields({ children, compact = false }: PropsWithChildren<{ compact?: boolean }>) {
  return <View style={formStyles.fields}>{Children.toArray(children).map((child, index) =>
    <View key={isValidElement(child) ? child.key ?? index : index} style={[formStyles.column, compact && { flexBasis: 160 }]}>{child}</View>)}</View>;
}

// Grouped records share a surface; do not nest a new card for every row.
export function RecordRow({ title, children }: PropsWithChildren<{ title: string }>) {
  return <View style={formStyles.record}>
    <Text variant="titleSmall" accessibilityRole="header">{title}</Text>
    {children}
    <Divider />
  </View>;
}

// Entity names are content, not one-line button labels. Keep the full identity visible.
export function RecordAction({ label, description, accessibilityLabel, disabled = false, appearance = 'row', onPress }:
  { label: string; description?: string; accessibilityLabel?: string; disabled?: boolean; appearance?: 'row' | 'card'; onPress: () => void }) {
  const theme = useTheme();
  return <List.Item title={label} description={description} titleNumberOfLines={0} descriptionNumberOfLines={0}
    accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (description ? `${label}. ${description}` : label)}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    titleStyle={{ ...(appearance === 'card' ? theme.fonts.titleMedium : theme.fonts.labelLarge), color: disabled ? theme.colors.onSurfaceDisabled : appearance === 'card' ? theme.colors.onSurface : theme.colors.primary }}
    right={props => <List.Icon {...props} icon="chevron-right" color={disabled ? theme.colors.onSurfaceDisabled : theme.colors.primary} />}
    style={appearance === 'card' ? { minHeight: layout.touchTarget, paddingHorizontal: spacing.compact,
      borderWidth: 1, borderColor: theme.colors.outlineVariant, borderRadius: shape.surface, backgroundColor: theme.colors.surface }
      : { minHeight: layout.touchTarget, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }} />;
}

export function ChoiceCard({ label, selected, disabled, onPress, children }:
  PropsWithChildren<{ label: string; selected: boolean; disabled?: boolean; onPress: () => void }>) {
  const theme = useTheme();
  return <TouchableRipple onPress={onPress} disabled={disabled} accessibilityRole="button"
    {...(Platform.OS === 'web' ? { 'aria-pressed': selected, 'aria-disabled': !!disabled } : {})}
    accessibilityLabel={label} accessibilityState={{ selected, disabled: !!disabled }}
    style={[formStyles.choice, { borderColor: selected ? theme.colors.primary : theme.colors.outlineVariant,
      backgroundColor: selected ? theme.colors.primaryContainer : theme.colors.surface }]}>
    <View style={formStyles.choiceContent}>
      <View style={formStyles.choiceHeading}>
        <Text variant="titleMedium" style={{ flex: 1 }}>{label}</Text>
        <Icon source={selected ? 'check-circle' : 'circle-outline'} size={24} color={theme.colors.primary} />
      </View>
      {children}
    </View>
  </TouchableRipple>;
}

const formStyles = StyleSheet.create({
  field: { gap: spacing.xs, width: '100%' }, feedback: { paddingVertical: 0 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.compact },
  column: { flexGrow: 1, flexBasis: 240, minWidth: 0, maxWidth: '100%' },
  record: { gap: spacing.sm, paddingTop: spacing.sm },
  choice: { borderWidth: 1, borderRadius: shape.control, overflow: 'hidden', minHeight: layout.touchTarget, flexGrow: 1 },
  choiceContent: { padding: spacing.md, gap: spacing.sm },
  choiceHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
