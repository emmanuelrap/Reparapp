import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Modal, Portal, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { helpTopics } from '../domain/help-guide';
import { colors, layout, shape, spacing } from '../theme';
import { ActionButton } from './components';
import { WorkReveal } from './work-surfaces';

// Botón «?» de la barra superior. Abre una guía corta: temas, y en cada tema sus pasos.
export function HelpButton({ color = colors.onHeader }: { color?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <IconButton icon="help-circle-outline" iconColor={color} accessibilityLabel="Ayuda: cómo usar la app" onPress={() => setOpen(true)} />
    <HelpGuide visible={open} onClose={() => setOpen(false)} />
  </>;
}

export function HelpGuide({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [index, setIndex] = useState<number | null>(null);
  const topic = index === null ? null : helpTopics[index];
  const close = () => { setIndex(null); onClose(); };
  return <Portal>
    <Modal visible={visible} onDismiss={close} contentContainerStyle={[guide.sheet, { backgroundColor: theme.colors.surface }]}>
      <View style={guide.header}>
        {topic ? <IconButton icon="arrow-left" accessibilityLabel="Volver a los temas" onPress={() => setIndex(null)} /> : null}
        <Text variant="titleLarge" accessibilityRole="header" style={guide.title}>{topic ? topic.title : 'Cómo usar la app'}</Text>
        <IconButton icon="close" accessibilityLabel="Cerrar la ayuda" onPress={close} />
      </View>
      <ScrollView contentContainerStyle={guide.body}>
        {topic ? <WorkReveal key={topic.key} style={guide.body}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>{topic.summary}</Text>
          {topic.steps.map((step, n) => <View key={n} style={guide.step}>
            <View style={[guide.number, { backgroundColor: theme.colors.primary }]}><Text variant="labelLarge" style={{ color: theme.colors.onPrimary }}>{n + 1}</Text></View>
            <Text variant="bodyLarge" style={guide.stepText}>{step}</Text>
          </View>)}
          <View style={guide.nav}>
            {index! > 0 ? <ActionButton icon="chevron-left" onPress={() => setIndex(index! - 1)}>{helpTopics[index! - 1].title}</ActionButton> : <View />}
            {index! < helpTopics.length - 1 ? <ActionButton mode="contained-tonal" icon="chevron-right" contentStyle={{ flexDirection: 'row-reverse' }} onPress={() => setIndex(index! + 1)}>Siguiente</ActionButton> : <ActionButton mode="contained" onPress={close}>Listo</ActionButton>}
          </View>
        </WorkReveal> : helpTopics.map((t, n) => <TouchableRipple key={t.key} accessibilityRole="button" accessibilityLabel={t.title} onPress={() => setIndex(n)} style={[guide.row, { borderColor: theme.colors.outlineVariant }]}>
          <View style={guide.rowInner}>
            <View style={[guide.glyph, { backgroundColor: theme.colors.primaryContainer }]}><Icon source={t.icon} size={22} color={theme.colors.onPrimaryContainer} /></View>
            <View style={guide.stepText}><Text variant="titleSmall">{t.title}</Text><Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t.summary}</Text></View>
            <Icon source="chevron-right" size={22} color={theme.colors.onSurfaceVariant} />
          </View>
        </TouchableRipple>)}
      </ScrollView>
    </Modal>
  </Portal>;
}

const guide = StyleSheet.create({
  sheet: { margin: spacing.md, borderRadius: shape.hero, maxHeight: '90%', width: '100%', maxWidth: layout.dialogWidth, alignSelf: 'center', overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  title: { flex: 1, fontWeight: '800', paddingHorizontal: spacing.sm },
  body: { padding: spacing.md, gap: spacing.compact },
  row: { borderWidth: 1, borderRadius: shape.surface },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.compact, padding: spacing.compact, minHeight: layout.touchTarget },
  glyph: { width: 40, height: 40, borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: spacing.compact, alignItems: 'flex-start' },
  number: { width: 28, height: 28, borderRadius: shape.pill, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, minWidth: 0 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
});
