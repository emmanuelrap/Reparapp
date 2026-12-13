import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';
import type { JobDetail, JobStatus } from '../domain/types';
import { activeHomeStatuses, priorityLabels } from '../domain/workshop-home';
import { jobStatusStyle, layout, spacing, shape } from '../theme';
import { JobStatusBadge, statusLabels, workshopDate } from './components';
import { WorkReveal, WorkSurface } from './work-surfaces';
import { longTextWrap } from './text-wrap';
import { shortId } from './shared';

// Private composition for the real Home/Jobs views, not a shared card replacement.
export function HomeStatusSummary({ counts, onSelect }: {
  counts: Record<JobStatus, number>; onSelect: (status: JobStatus) => void;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  return <WorkReveal><View style={homeJobsVisual.metrics}>
    {activeHomeStatuses.map(status => <TouchableRipple key={status}
      onPress={() => onSelect(status)} accessibilityRole="button"
      accessibilityLabel={`${statusLabels[status]}: ${counts[status]}. Ver trabajos`}
      style={[homeJobsVisual.metric, { flexBasis: width < 768 ? '46%' : '22%', backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
      <View style={homeJobsVisual.metricContent}>
        <View style={[homeJobsVisual.metricGlyph,{backgroundColor:jobStatusStyle[status].background}]}><Icon source={jobStatusStyle[status].icon} size={20} color={jobStatusStyle[status].foreground} /></View>
        <View style={homeJobsVisual.metricLabel}><Text variant="labelLarge" style={longTextWrap}>{statusLabels[status]}</Text>
          <Text variant="headlineSmall">{counts[status]}</Text></View>
      </View>
    </TouchableRipple>)}
  </View></WorkReveal>;
}

export function HomePriorityEmpty() {
  const { colors } = useTheme();
  return <WorkSurface style={[homeJobsVisual.priorityEmpty,{backgroundColor:colors.primaryContainer,borderColor:colors.primaryContainer}]}>
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon source="check-circle-outline" color={colors.onPrimaryContainer} size={28} />
    </View>
    <View style={homeJobsVisual.identity}>
      <Text variant="titleMedium">No hay trabajos que requieran atención</Text>
      <Text variant="bodyMedium" style={{color:colors.onSurfaceVariant}}>Aquí verás los trabajos con atención pendiente.</Text>
    </View>
  </WorkSurface>;
}

export function JobListRecord({ detail, timezone, onOpen, priorityDay, cover, financial }: {
  detail: JobDetail; timezone: string; onOpen: () => void;
  priorityDay?: string; cover?: ReactNode; financial?: ReactNode;
}) {
  const theme = useTheme();
  const { job, customer, vehicle } = detail;
  return <WorkSurface style={homeJobsVisual.record}>
    <View style={homeJobsVisual.recordColumns}>
      <View style={homeJobsVisual.recordMain}>
    <TouchableRipple onPress={onOpen} accessibilityRole="button"
      accessibilityLabel={'Abrir trabajo de ' + vehicle.description + ', cliente ' + customer.name}
      accessibilityHint="Ver detalle del trabajo" style={homeJobsVisual.openRecord}>
      <View style={homeJobsVisual.recordHeading}>
        <View style={homeJobsVisual.identity}><Text variant="titleMedium" style={longTextWrap}>{vehicle.description}</Text>
          <Text variant="bodyMedium" style={longTextWrap}>{customer.name}</Text></View>
        <Icon source="chevron-right" size={24} color={theme.colors.primary} />
      </View>
    </TouchableRipple>
    <View style={homeJobsVisual.metadata}><JobStatusBadge status={job.status} />
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>#{shortId(job.id)}</Text></View>
    {priorityDay ? priorityLabels(job, priorityDay).map(label => <Text key={label} variant="labelMedium">{label}</Text>) : null}
    <Text variant="bodyMedium" style={longTextWrap}>{job.intake_reason}</Text>
      </View>
      <View style={[homeJobsVisual.recordAside,{backgroundColor:theme.colors.elevation.level1}]}>
        <View style={homeJobsVisual.asideDates}>
          <Text variant="labelLarge">Entrega estimada</Text>
          <Text variant="bodyMedium">{job.planned_delivery_date ?? 'Sin fecha estimada'}</Text>
          <Text variant="bodySmall" style={{color:theme.colors.onSurfaceVariant}}>Recibido: {workshopDate(job.created_at,timezone)}</Text>
        </View>
        {financial}
      </View>
    </View>
    {/* Photo loading/retry stays outside the open target: no nested buttons. */}
    {cover}
  </WorkSurface>;
}

export const homeJobsVisual = StyleSheet.create({
  dashboard: { gap: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  filterHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  controls: { gap: spacing.sm, padding: spacing.compact },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: { flexGrow: 1, minHeight: layout.touchTarget, borderRadius: shape.surface, borderWidth: 1, overflow: 'hidden' },
  metricContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.compact },
  priorityEmpty: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  metricLabel: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: spacing.xs },
  shortcut: { borderTopWidth: 1, borderBottomWidth: 1, minHeight: layout.touchTarget },
  metricGlyph: { width: 32, height: 32, borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' },
  identity: { flex: 1, minWidth: 0, gap: spacing.xs },
  record: { gap: spacing.compact, padding: spacing.md },
  recordColumns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  recordMain: { flexBasis: 300, flexGrow: 2, flexShrink: 1, minWidth: 0, gap: spacing.sm },
  recordAside: { flexBasis: 228, flexGrow: 1, flexShrink: 1, minWidth: 0, gap: spacing.sm, padding: spacing.compact, borderRadius: shape.control },
  asideDates: { gap: spacing.xs },
  openRecord: { minHeight: layout.touchTarget },
  recordHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
