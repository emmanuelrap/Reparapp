import { priorityLabels } from '../domain/workshop-home';
import { useEffect, useRef, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { Platform, View } from 'react-native';
import { Button, Card, Icon, Text, useTheme } from 'react-native-paper';
import { LoadingGlyph, LoadingIndicator } from './LoadingFeedback';
import type { JobDetail, JobStatus } from '../domain/types';
import { shortId, styles } from './shared';
import { jobStatusStyle, spacing, shape } from '../theme';
import { StateLabel } from './secondary-feedback';
import { syncButtonState } from './button-state';

// Paper owns colors, typography, feedback and shape; wrappers own repeated behavior.
type ActionButtonProps = Omit<ComponentProps<typeof Button>, 'touchableRef'> & { touchableRef?: RefObject<View | null> };
function isModernButtonTheme(theme: ActionButtonProps['theme']): theme is Extract<NonNullable<ActionButtonProps['theme']>, { version?: 3 }> | undefined {
  return theme?.version !== 2 && theme?.isV3 !== false;
}
export function ActionButton({ loading, disabled, contentStyle, style, accessibilityState, touchableRef, ...props }: ActionButtonProps) {
  const theme = useTheme();
  const colors = { ...theme.colors, ...props.theme?.colors };
  // Busy remains disabled; only its presentation differs from an unavailable action.
  const buttonTheme = loading && isModernButtonTheme(props.theme) ? { ...props.theme, colors: { ...props.theme?.colors,
    surfaceDisabled: colors.primaryContainer, onSurfaceDisabled: colors.onPrimaryContainer } } : props.theme;
  const internalTarget = useRef<View>(null);
  const target = touchableRef ?? internalTarget;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = target.current as unknown;
    if (element instanceof HTMLElement) syncButtonState(element, {
      expanded: accessibilityState?.expanded, selected: accessibilityState?.selected, busy: !!loading,
    });
  }, [target, accessibilityState?.expanded, accessibilityState?.selected, loading]);
  // Paper still declares a non-nullable ref, although React initializes host refs to null.
  return <Button {...props} touchableRef={target as NonNullable<ComponentProps<typeof Button>['touchableRef']>} loading={false} disabled={disabled || loading}
    theme={buttonTheme}
    icon={loading ? ({ size, color }) => <LoadingGlyph size={size} color={color} /> : props.icon}
    accessibilityLabel={props.accessibilityLabel ?? (typeof props.children === 'string' ? props.children : undefined)}
    accessibilityState={{ ...accessibilityState, disabled: !!(disabled || loading), busy: !!loading }}
    contentStyle={[styles.button, contentStyle]} style={[styles.buttonShape, { maxWidth: '100%', flexShrink: 1 },
      loading && props.mode === 'outlined' && { borderColor: colors.primary }, style]} />;
}
export const statusLabels: Record<JobStatus, string> = {
  new: 'Recibido', in_progress: 'En proceso', blocked: 'Detenido', completed: 'Terminado', delivered: 'Entregado', cancelled: 'Cancelado',
};
export function JobStatusBadge({ status }: { status: JobStatus }) {
  const visual = jobStatusStyle[status];
  return <StateLabel label={statusLabels[status]} icon={visual.icon} colors={visual} />;
}
export function DataState({ loading = false, error, empty, onRetry }: {
  loading?: boolean; error?: string; empty?: string; onRetry?: () => void;
}) {
  const theme = useTheme();
  if (!loading && !error && !empty) return null;
  return <View style={styles.gap}>
    {loading && !(error && onRetry) ? <LoadingIndicator label="Consultando información" /> : null}
    {error ? <View style={{ padding: spacing.md, borderRadius: shape.control, backgroundColor: theme.colors.errorContainer }}>
      <Text variant="bodySmall" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: theme.colors.onErrorContainer }}>{error}</Text>
    </View> : null}
    {!loading && !error && empty ? <View style={{ padding: spacing.lg, gap: spacing.sm, alignItems: 'center' }}>
      <Icon source="clipboard-text-outline" size={28} color={theme.colors.onSurfaceVariant} />
      <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>{empty}</Text>
    </View> : null}
    {error && onRetry ? <ActionButton mode="outlined" onPress={onRetry} loading={loading}>Reintentar</ActionButton> : null}
  </View>;
}
// Día, mes corto y hora sin segundos: se lee de un vistazo en el celular.
const dateParts = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' } as const;
export function workshopDate(iso: string, timezone: string) {
  return new Date(iso).toLocaleString('es-MX', { ...dateParts, timeZone: timezone });
}
export function JobCard({ detail, timezone, onOpen, priorityDay,cover,financial }: { detail: JobDetail; timezone: string; onOpen: () => void; priorityDay?: string;cover?:ReactNode;financial?:ReactNode }) {
  const { job, customer, vehicle } = detail;
  const theme = useTheme();
  return <Card mode="outlined" style={[styles.surface, { borderColor: theme.colors.outlineVariant }]}>
    <Card.Content style={styles.gap}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}><JobStatusBadge status={job.status} />
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>#{shortId(job.id)}</Text></View>
      <View style={{ gap: spacing.xxs }}><Text variant="titleLarge">{vehicle.description}</Text>
        <View style={styles.row}><Icon source="account-outline" size={18} color={theme.colors.onSurfaceVariant} />
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant, flexShrink: 1 }}>{customer.name}</Text></View></View>
      {priorityDay ? priorityLabels(job, priorityDay).map(label => <Text key={label} variant="labelMedium" style={{ color: jobStatusStyle.blocked.foreground }}>{label}</Text>) : null}
      {cover}
      <Text numberOfLines={2}>{job.intake_reason}</Text>
      <View style={{ gap: spacing.xs, padding: spacing.compact, borderRadius: shape.control, backgroundColor: theme.colors.elevation.level2 }}>
        <View style={styles.row}><Icon source="calendar-clock-outline" size={20} color={theme.colors.primary} />
          <Text variant="bodySmall">Entrega estimada: {job.planned_delivery_date ?? 'Sin fecha estimada'}</Text></View>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Recibido: {workshopDate(job.created_at, timezone)}</Text>
      </View>
        {financial}
    </Card.Content>
    <Card.Actions><ActionButton mode="contained-tonal" icon="arrow-right" accessibilityLabel={'Abrir trabajo de ' + vehicle.description + ', cliente ' + customer.name}
      onPress={onOpen}>Ver detalle</ActionButton></Card.Actions>
  </Card>;
}
