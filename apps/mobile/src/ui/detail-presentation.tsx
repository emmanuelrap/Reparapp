import { Platform, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import type { JobStatus } from '../domain/types';
import { shape, spacing } from '../theme';
import { JobStatusBadge, workshopDate } from './components';
import { longTextWrap } from './text-wrap';
import { shortId } from './shared';

// Private detail identity: no lookups, state, actions or capture owners.
export function DetailIdentity({ equipment, customer, jobId, status, receivedAt, timezone, headingId, label = 'ORDEN DE TRABAJO' }: {
  equipment: string; customer: string; jobId: string; status: JobStatus;
  receivedAt: string; timezone: string; headingId?: string; label?: string;
}) {
  const theme = useTheme();
  return <View style={[detailVisual.identity, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }]}>
    <Text variant="labelMedium" style={[detailVisual.eyebrow, { color: theme.colors.primaryContainer }]}>{label}</Text>
    <View style={detailVisual.heading}>
      <View style={detailVisual.entity}><Text nativeID={headingId} {...(Platform.OS==='web'&&headingId?{tabIndex:-1}:{})} variant="headlineSmall" style={[longTextWrap, { color: theme.colors.onPrimary }]} accessibilityRole="header">{equipment}</Text>
        <Text variant="bodyMedium" style={[longTextWrap, { color: theme.colors.primaryContainer }]}>{customer}</Text></View>
      <JobStatusBadge status={status} />
    </View>
    <View style={detailVisual.metadata}>
      <Text variant="bodySmall" style={{ color: theme.colors.primaryContainer }}>Trabajo #{shortId(jobId)}</Text>
      <Text variant="bodySmall" style={{ color: theme.colors.primaryContainer }}>Recibido: {workshopDate(receivedAt, timezone)}</Text>
    </View>
  </View>;
}

export const detailVisual = StyleSheet.create({
  operational: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: spacing.md },
  followupColumn: { flexBasis: 420, flexGrow: 2, flexShrink: 1, minWidth: 0 },
  supportColumn: { flexBasis: 280, flexGrow: 1, flexShrink: 1, minWidth: 0, gap: spacing.sm },
  identity: { gap: spacing.sm, padding: spacing.lg, borderRadius: shape.hero, borderWidth: 1 },
  eyebrow: { letterSpacing: 1.4, fontWeight: '700' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.sm },
  entity: { flex: 1, flexBasis: 160, minWidth: 0, gap: spacing.xs },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { gap: spacing.xs, alignItems: 'flex-start' },
});
