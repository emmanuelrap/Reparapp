import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Icon, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { spacing, shape, layout, jobStatusStyle, depth } from '../theme';
import type { JobStatus } from '../domain/types';
import { money } from '../domain/job-items';
import { paymentBalance, type PaymentSummary } from '../domain/job-payments';
import { statusLabels } from './components';
import { detailSections, type DetailSection } from './workspace-model';
import { WorkReveal } from './work-surfaces';
import { SelectionButton } from './SelectionButton';

// Headings focused by code (for screen readers) show no focus ring on web.
export function SectionHeading({ title, subtitle, action, headingId, prominent = false }: { title: string; subtitle?: string; action?: ReactNode; headingId?: string; prominent?: boolean }) {
  const theme = useTheme();
  return <View style={visual.heading}>
    <View style={visual.headingText}><Text variant={prominent ? "headlineSmall" : "titleLarge"} accessibilityRole="header" nativeID={headingId}
      {...(Platform.OS==='web'&&headingId?{tabIndex:-1,style:{outlineStyle:'none'} as object}:{})}>{title}</Text>
      {subtitle ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{subtitle}</Text> : null}</View>
    {action}
  </View>;
}
export function FormStep({ number, title, divided = false }: { number: number; title: string; divided?: boolean }) {
  const theme = useTheme();
  return <View style={[visual.step, divided && { backgroundColor: theme.colors.elevation.level2, borderRadius: shape.control, padding: spacing.sm }]}>
    <View style={{ minWidth: 32, height: 32, paddingHorizontal: spacing.sm, borderRadius: shape.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary }}>
      <Text variant="labelLarge" style={{ color: theme.colors.onPrimary }}>{number}</Text>
    </View>
    <Text variant={divided?"titleLarge":"titleMedium"} accessibilityRole="header" style={{ flex: 1 }}>{title}</Text>
  </View>;
}
export function StatusTile({ status, count, onPress }: { status: JobStatus; count: number; onPress: () => void }) {
  const theme = useTheme(), visualStatus = jobStatusStyle[status];
  const { width } = useWindowDimensions();
  return <Surface elevation={0} style={[visual.tile, { flexBasis: width < 768 ? '46%' : '22%', borderColor: theme.colors.outlineVariant }]}>
    <TouchableRipple onPress={onPress} accessibilityRole="button" accessibilityLabel={`${statusLabels[status]}: ${count}. Ver trabajos`} style={visual.ripple}>
      <View style={visual.tileContent}>
        <View style={visual.heading}><View style={[visual.tileGlyph, { backgroundColor: visualStatus.background }]}><Icon source={visualStatus.icon} size={22} color={visualStatus.foreground} /></View><Text variant="headlineSmall">{count}</Text></View>
        <Text variant="labelLarge">{statusLabels[status]}</Text>
      </View>
    </TouchableRipple>
  </Surface>;
}
export function DetailWorkspace({ children }: { children: Record<DetailSection, ReactNode> }) {
  const [active, setActive] = useState<DetailSection>('work');
  const theme = useTheme();
  return <View style={visual.stack}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[visual.tabs, { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface }]}
      contentContainerStyle={visual.tabRow}>{detailSections.map(section => <SelectionButton key={section.key}
      selected={active === section.key} icon={section.icon} label={section.label}
      onPress={() => setActive(section.key)} />)}</ScrollView>
    {detailSections.map(section => <View key={section.key} style={[visual.stack, active !== section.key && { display: 'none' }]}
      accessibilityElementsHidden={active !== section.key} importantForAccessibility={active === section.key ? 'auto' : 'no-hide-descendants'}>
      <WorkReveal active={active === section.key} style={visual.stack}>{children[section.key]}</WorkReveal>
    </View>)}
  </View>;
}
export function MoneyOverview({ summary }: { summary: PaymentSummary | null }) {
  const theme = useTheme();
  const balance = summary ? paymentBalance(summary) : null;
  const amount = balance?.balance, indeterminate = amount == null;
  const balanceDetail = amount == null
    ? summary ? summary.item_count===0 ? 'Sin conceptos registrados.' : summary.unpriced_count===1 ? '1 concepto sin precio.' : `${summary.unpriced_count} conceptos sin precio.` : 'Consulta Cobros para ver el saldo.'
    : `${amount < 0 ? 'Saldo a favor' : 'Saldo pendiente'}: ${money(Math.abs(amount))}`;
  return <View style={[visual.money, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
    <View style={[visual.moneyGlyph, { backgroundColor: theme.colors.primaryContainer }]}><Icon source="cash-multiple" size={22} color={theme.colors.primary} /></View>
    <View style={visual.moneyText}><Text variant={indeterminate?'titleMedium':'labelLarge'}>{balance?.label ?? 'Resumen de cobros'}</Text>
      <Text variant={indeterminate?'bodySmall':'headlineSmall'}>{balanceDetail}</Text></View>
    {summary ? <View style={visual.moneyTotals}><Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Registrado: {money(summary.total_registered_cents)}</Text>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Pagado: {money(summary.paid_cents)}</Text></View> : null}
  </View>;
}
export const visual = StyleSheet.create({
  step: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.sm },
  stack: { gap: spacing.md }, heading: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  headingText: { flex: 1, minWidth: 160, gap: spacing.xs },
  tile: { flexGrow: 1, minWidth: 136, borderWidth: 1, borderRadius: shape.surface, ...Platform.select({ web: { boxShadow: depth.web } as object, default: {} }) },
  tileGlyph: { width: 40, height: 40, borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' },
  ripple: { borderRadius: shape.surface, overflow: 'hidden', minHeight: layout.touchTarget },
  tileContent: { padding: spacing.md, gap: spacing.sm },
  tabs: { flexGrow: 0, borderWidth: 1, borderRadius: shape.surface, padding: spacing.xs },
  tabRow: { flexDirection: 'row', gap: spacing.xs },
  money: { flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.compact, alignContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: shape.surface, padding: spacing.md, ...Platform.select({ web: { boxShadow: depth.web } as object, default: {} }) },
  moneyGlyph: { width: 40, height: 40, borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' },
  moneyText: { flex: 1, flexBasis: '50%', minWidth: 0, gap: spacing.xs },
  moneyTotals: { maxWidth: '100%', gap: spacing.xs },
});
