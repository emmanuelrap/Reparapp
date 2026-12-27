import { useContext, type PropsWithChildren } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContext } from '@react-navigation/native';
import { DomainError } from '../domain/types';
import { colors, depth, layout, shape, spacing } from '../theme';

export function Page({ children, variant = 'form', noHeader = false }: PropsWithChildren<{ variant?: 'form' | 'workspace'; noHeader?: boolean }>) {
  const theme = useTheme();
  // Outside a stack screen there is no header: fill the status bar area with the
  // header ink so content clears the notch and the light status icons stay readable.
  const navigation = useContext(NavigationContext), { top } = useSafeAreaInsets();
  const headerless = noHeader || navigation === undefined;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
    {headerless && top > 0 ? <View style={{ height: top, backgroundColor: colors.header }} /> : null}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, variant === 'workspace' && styles.workspace]}>{children}</ScrollView>
  </SafeAreaView>;
}
export function DemoNotice() {
  const theme = useTheme();
  return <SafeAreaView edges={['bottom']} style={{ padding: spacing.sm, backgroundColor: theme.colors.secondaryContainer }}>
    <Text variant="bodySmall" style={{ color: theme.colors.onSecondaryContainer, textAlign: 'center' }} accessibilityRole="text">
      Entorno de prueba · Datos ficticios · Guardado local
    </Text>
  </SafeAreaView>;
}
export function Section({ title, children, headingId, tone = 'default' }: PropsWithChildren<{ title: string; headingId?: string; tone?: 'default' | 'summary' }>) {
  const theme = useTheme();
  return <Card mode="outlined" style={[styles.surface, { borderColor: theme.colors.outlineVariant, ...(tone === 'summary' && { backgroundColor: theme.colors.elevation.level2 }) }]}><Card.Content {...(Platform.OS === 'web' ? { dataSet: { focusReturn: 'section' } } : {})} style={styles.gap}>
    <Text variant="titleMedium" accessibilityRole="header" nativeID={headingId} {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})}>{title}</Text>{children}
  </Card.Content></Card>;
}
export function errorMessage(error: unknown): string {
  if (!(error instanceof DomainError)) return 'No se pudo completar la operación. Conserva el borrador y vuelve a intentar.';
  const messages = {
    AUTH_REQUIRED: 'Inicia sesión para continuar.',
    SESSION_CHANGED: 'La cuenta cambió durante la operación. Vuelve a la cuenta anterior y comprueba el resultado antes de reintentar.',
    ACCESS_DENIED: 'Esta identidad no tiene acceso al negocio seleccionado.',
    VALIDATION_ERROR: 'Revisa los campos señalados antes de guardar.',
    REFERENCE_UNAVAILABLE: 'La ficha no está disponible. Elige una ficha de este negocio.',
    IDEMPOTENCY_CONFLICT: 'Ese guardado ya tiene otros datos. No se creó otro trabajo.',
    DRAFT_CONFLICT: 'Hay otro borrador pendiente. Vuelve a consultarlo antes de continuar.',
    STORAGE_ERROR: 'No se pudo leer o confirmar el almacenamiento local. No borres datos; vuelve a intentar.',
    REMOTE_ERROR: 'No se confirmó el guardado. Conserva el borrador y reintenta la misma recepción.',
    OPERATION_UNAVAILABLE: 'La recepción no está disponible por configuración o permisos del servidor. Conserva el borrador pendiente.',
    CONFIGURATION_ERROR: 'Configuración inválida. Revisa el modo de datos y la plantilla de variables.',
    PLAN_REQUIRED: 'Tu prueba gratis terminó o tu plan no cubre este taller. Tus datos siguen aquí; para registrar trabajos nuevos, activa tu plan en Mi suscripción. El borrador se conserva.',
  };
  return messages[error.code];
}
export const shortId = (id: string) => id.slice(-6);
export const formatDate = (iso: string) => new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mazatlan' });
export const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, flexGrow: 1, width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center', paddingBottom: spacing.xl },
  workspace: { maxWidth: layout.workspaceWidth },
  gap: { gap: spacing.compact }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  button: { minHeight: layout.touchTarget }, buttonShape: { borderRadius: shape.control },
  surface: { borderRadius: shape.surface, ...Platform.select({ web: { boxShadow: depth.web } as object, default: {} }) }, input: { marginVertical: spacing.xs },
  separator: { height: spacing.compact },
});
