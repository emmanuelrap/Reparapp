import { useEffect, useId, useRef, type ComponentProps } from 'react';
import { Platform, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog as PaperDialog } from 'react-native-paper';
import { layout, shape, spacing } from '../theme';
import { focusDialog } from './dialog-focus';

// Preserve Paper's native dismissal/subcomponents; enhance web keyboard focus.
function AppDialogRoot({ style, testID, focusReturnId, ...props }: ComponentProps<typeof PaperDialog> & { focusReturnId?: string }) {
  const { height } = useWindowDimensions(), { top, bottom } = useSafeAreaInsets();
  const uniqueId = useId(), id = testID ?? `dialog-${uniqueId}`;
  const dismiss = useRef<(() => void) | undefined>(undefined);
  dismiss.current = (props.dismissableBackButton ?? props.dismissable ?? true) ? props.onDismiss : undefined;
  useEffect(() => {
    if (Platform.OS !== 'web' || !props.visible) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fallback = (focusReturnId ? document.getElementById(focusReturnId) : null)
      ?? previous?.closest('[data-focus-return="section"]')?.querySelector<HTMLElement>('[role="heading"]') ?? null;
    let cleanup: (() => void) | undefined;
    const attach = () => {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-testid]'));
      const surface = nodes.find(element => element.dataset.testid === `${id}-surface`);
      if (!surface || cleanup) return;
      // Paper Dialog does not expose Modal's overlay label; localize its web backdrop.
      nodes.find(element => element.dataset.testid === `${id}-backdrop`)?.setAttribute('aria-label', 'Cerrar diálogo');
      cleanup = focusDialog(surface, previous, () => dismiss.current?.(),
        () => (focusReturnId ? document.getElementById(focusReturnId) : null) ?? fallback);
      observer.disconnect();
    };
    const observer = new MutationObserver(attach);
    observer.observe(document.body, { childList: true, subtree: true });
    attach();
    return () => { observer.disconnect(); cleanup?.(); };
  }, [id, props.visible, focusReturnId]);
  // Remove a closed decision immediately: no exit fade with reset/obsolete content.
  // Keep this after the hooks so web focus cleanup and native back behavior stay intact.
  if (!props.visible) return null;
  return <PaperDialog {...props} testID={id} style={[{
    alignSelf: 'center', width: '92%', maxWidth: layout.dialogWidth,
    maxHeight: Math.max(0, height - top - bottom - spacing.lg * 2),
    borderRadius: shape.surface, marginHorizontal: 0, marginVertical: spacing.lg,
  }, style]} />;
}
function AppDialogActions({ style, ...props }: ComponentProps<typeof PaperDialog.Actions>) {
  return <PaperDialog.Actions {...props} style={[{ flexShrink: 0, flexWrap: 'wrap', rowGap: spacing.sm }, style]} />;
}
function AppDialogContent({ style, ...props }: ComponentProps<typeof PaperDialog.Content>) {
  // Only the body scrolls: decisions remain reachable without truncating context.
  return <ScrollView style={{ flexGrow: 0, flexShrink: 1, minHeight: 0 }}
    keyboardShouldPersistTaps="handled" tabIndex={Platform.OS === 'web' ? 0 : undefined}
    accessibilityLabel="Contenido del diálogo">
    <PaperDialog.Content {...props} style={[{ gap: spacing.sm }, style]} />
  </ScrollView>;
}
export const Dialog = Object.assign(AppDialogRoot, {
  Title: PaperDialog.Title, Content: AppDialogContent,
  Actions: AppDialogActions, ScrollArea: PaperDialog.ScrollArea,
  Icon: PaperDialog.Icon,
});
