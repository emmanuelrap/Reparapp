import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useId, useState } from 'react';
import { Linking, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { ActionButton as Button } from './components';
import type { PublicRoutes } from './AccessContext';
import { Page } from './shared';
import { useAccess } from './AccessContext';
import { WorkReveal } from './work-surfaces';
import { contactUrl, featuredPlans, maxSelfServeLocations, monthlyPrice, onlinePaymentReady, perLocation, pesos, trialDays } from '../domain/plans';
import { colors, depth, motion, shape, spacing } from '../theme';

// Funciones que la app ya tiene. No agregar aquí nada que no exista.
const features = [
  { icon: 'clipboard-text-outline', title: 'Recepción en tres pasos', text: 'Cliente, vehículo o equipo y servicios, sin papeles.' },
  { icon: 'progress-wrench', title: 'Seguimiento por estado', text: 'Ve qué está recibido, en proceso, detenido o terminado y listo para entregar.' },
  { icon: 'card-account-details-outline', title: 'Clientes y vehículos', text: 'Cada ficha guarda su historial de trabajos.' },
  { icon: 'camera-outline', title: 'Fotos y videos', text: 'Evidencia de cómo llegó y cómo se entrega.' },
  { icon: 'cash-multiple', title: 'Presupuestos y pagos', text: 'Anticipos, abonos y saldo pendiente de cada trabajo.' },
  { icon: 'shield-check-outline', title: 'Garantías', text: 'Registra la garantía y atiende reclamaciones.' },
  { icon: 'cog-outline', title: 'Servicios y refacciones', text: 'Tu catálogo de servicios, insumos y tiendas.' },
  { icon: 'whatsapp', title: 'Avisos al cliente', text: 'Mensaje por WhatsApp y enlace privado para consultar su trabajo.' },
  { icon: 'account-group-outline', title: 'Equipo y locales', text: 'Invita trabajadores y administra varios locales.' },
  { icon: 'chart-box-outline', title: 'Reportes', text: 'Pagos y trabajos por periodo, y resumen en PDF.' },
];

const steps = [
  { title: 'Recibe', text: 'Registra el vehículo o equipo con su cliente y los servicios.' },
  { title: 'Da seguimiento', text: 'Actualiza el estado, agrega fotos, refacciones y pagos.' },
  { title: 'Entrega', text: 'Avisa al cliente, cobra el saldo y deja la garantía registrada.' },
];

export function WelcomeScreen({ navigation }: NativeStackScreenProps<PublicRoutes, 'Welcome'>) {
  const { mode = 'demo', openInvite } = useAccess();
  const theme = useTheme();
  const headingId = useId();
  const real = mode === 'supabase';
  useFocusEffect(useCallback(() => {
    if (Platform.OS === 'web') document.getElementById(headingId)?.focus();
  }, [headingId]));
  const login = () => navigation.navigate('Login');
  const register = () => navigation.navigate('Register');
  const muted = { color: theme.colors.onSurfaceVariant };
  const contact = contactUrl;
  const surface = { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant };
  return <Page noHeader>
    <WorkReveal style={[landing.hero, lift]}>
      <View style={landing.brandRow}>
        <View style={landing.brandMark}><Icon source="wrench" size={18} color={colors.onPrimary} /></View>
        <Text variant="titleMedium" style={landing.onInk}>Reparapp</Text>
        <View style={{ flex: 1 }} />
        <Button compact textColor={colors.onHeader} onPress={login}>Entrar</Button>
      </View>
      <Text variant="labelMedium" style={landing.eyebrow}>PARA TALLERES Y NEGOCIOS DE REPARACIÓN</Text>
      <Text variant="headlineMedium" accessibilityRole="header" nativeID={headingId} style={[landing.onInk, landing.title, focusable]}
        {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})}>Cada reparación en orden, desde que llega hasta que se entrega</Text>
      <Text variant="bodyLarge" style={landing.onInkMuted}>Recibe vehículos y equipos, da seguimiento, cobra y cuida tus garantías desde el celular.</Text>
      <View style={landing.actions}>
        {real ? <Button mode="contained" icon="store-plus" accessibilityLabel="Crear cuenta de propietario" onPress={register}>Crear cuenta</Button> : null}
        <Button mode={real ? 'outlined' : 'contained'} icon="login" textColor={real ? colors.onHeader : undefined}
          style={real ? landing.outlineOnInk : undefined} onPress={login}>Iniciar sesión</Button>
        {openInvite ? <Button icon="account-plus" textColor={colors.onHeader} accessibilityLabel="Tengo una invitación" onPress={openInvite}>Invitación</Button> : null}
      </View>
    </WorkReveal>

    <Text variant="titleLarge" accessibilityRole="header" style={landing.sectionTitle}>Todo lo que hace</Text>
    <View style={landing.grid}>
      {features.map((item, index) => <WorkReveal key={item.title} delay={index * motion.staggerMs} style={landing.cell}>
        <View style={[landing.card, surface, lift]}>
          <View style={[landing.glyph, { backgroundColor: theme.colors.primaryContainer }]}>
            <Icon source={item.icon} size={22} color={theme.colors.onPrimaryContainer} /></View>
          <View style={landing.cardText}>
            <Text variant="titleSmall">{item.title}</Text>
            <Text variant="bodyMedium" style={muted}>{item.text}</Text>
          </View>
        </View>
      </WorkReveal>)}
    </View>

    <Text variant="titleLarge" accessibilityRole="header" style={landing.sectionTitle}>Cómo funciona</Text>
    <View style={[landing.card, landing.column, surface, lift]}>
      {steps.map((step, index) => <View key={step.title} style={landing.step}>
        <View style={[landing.stepNumber, { backgroundColor: theme.colors.primary }]}>
          <Text variant="labelLarge" style={{ color: theme.colors.onPrimary }}>{index + 1}</Text></View>
        <View style={landing.cardText}>
          <Text variant="titleSmall">{step.title}</Text>
          <Text variant="bodyMedium" style={muted}>{step.text}</Text>
        </View>
      </View>)}
    </View>

    <Text variant="titleLarge" accessibilityRole="header" style={landing.sectionTitle}>Precios</Text>
    <Text variant="bodyMedium" style={muted}>Todos los planes traen todas las funciones y {trialDays} días gratis, sin tarjeta. Solo cambia cuántos talleres administras.</Text>
    <View style={landing.grid}>
      {featuredPlans.map((plan, index) => <WorkReveal key={plan.locations} delay={index * motion.staggerMs} style={landing.planCell}>
        <View style={[landing.card, landing.column, surface, plan.locations === 1 && { borderColor: theme.colors.primary, borderWidth: 2 }, lift]}>
          <Text variant="titleMedium">{plan.name}</Text>
          <Text variant="titleLarge" style={{ color: theme.colors.primary }}>{pesos(monthlyPrice(plan.locations) ?? 0)} al mes</Text>
          {plan.locations > 1 ? <Text variant="bodySmall" style={muted}>{pesos(perLocation(plan.locations) ?? 0)} por taller</Text> : null}
        </View>
      </WorkReveal>)}
    </View>
    <LocationsPicker contact={contact} />
    {!onlinePaymentReady ? <Text variant="bodySmall" style={muted}>El pago en línea estará disponible pronto.</Text> : null}

    <View style={[landing.card, landing.column, surface, lift]}>
      <Text variant="titleMedium">{real ? `Pruébala ${trialDays} días gratis` : 'Entra para probarla'}</Text>
      {real ? <Button mode="contained" icon="store-plus" onPress={register}>Crear cuenta</Button> : null}
      <Button mode={real ? 'text' : 'contained'} icon="login" onPress={login}>Ya tengo cuenta, iniciar sesión</Button>
    </View>
    {mode === 'demo' ? <Text variant="bodySmall" style={muted}>Esta versión usa datos ficticios. No ingreses información real del negocio.</Text> : null}
  </Page>;
}

// Selector de talleres: botones grandes para el dedo; el total sale de la misma tabla de precios.
function LocationsPicker({ contact }: { contact: string | null }) {
  const theme = useTheme();
  const [count, setCount] = useState(2);
  const custom = count > maxSelfServeLocations, total = monthlyPrice(count), each = perLocation(count);
  const label = custom ? `Más de ${maxSelfServeLocations}` : `${count} ${count === 1 ? 'taller' : 'talleres'}`;
  return <View style={[landing.card, landing.column, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }, lift]}>
    <Text variant="titleMedium">¿Cuántos talleres tienes?</Text>
    <View style={landing.stepper}>
      <IconButton mode="contained-tonal" icon="minus" size={28} accessibilityLabel="Un taller menos" disabled={count <= 1}
        onPress={() => setCount(n => Math.max(1, n - 1))} />
      <Text variant="titleLarge" style={landing.count} accessibilityLiveRegion="polite">{label}</Text>
      <IconButton mode="contained-tonal" icon="plus" size={28} accessibilityLabel="Un taller más" disabled={custom}
        onPress={() => setCount(n => Math.min(maxSelfServeLocations + 1, n + 1))} />
    </View>
    {total !== null && each !== null
      ? <Text variant="bodyLarge" style={landing.centered}><Text variant="titleLarge" style={{ color: theme.colors.primary }}>{pesos(total)}</Text> al mes{count > 1 ? ` · ${pesos(each)} por taller` : ''}</Text>
      : contact ? <Button mode="outlined" icon="message-text-outline" onPress={() => void Linking.openURL(contact)}>Mándanos mensaje</Button>
        : <Text variant="bodyMedium" style={[landing.centered, { color: theme.colors.onSurfaceVariant }]}>Precio a la medida. Pronto podrás escribirnos desde aquí.</Text>}
  </View>;
}

const lift = Platform.select({ web: { boxShadow: depth.web } as ViewStyle, default: depth.native }) as ViewStyle;
// El título recibe el foco al volver a esta pantalla; en web sin recuadro.
const focusable = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as object;

const landing = StyleSheet.create({
  hero: { backgroundColor: colors.header, borderRadius: shape.hero, padding: spacing.lg, gap: spacing.md },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandMark: { width: 32, height: 32, borderRadius: shape.control, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: colors.inversePrimary, letterSpacing: 1.2, fontWeight: '700' },
  title: { fontWeight: '800', letterSpacing: -0.4 },
  onInk: { color: colors.onHeader },
  onInkMuted: { color: colors.inverseOnSurface },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
  outlineOnInk: { borderColor: colors.outline },
  sectionTitle: { fontWeight: '800', marginTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.compact },
  cell: { flexGrow: 1, flexBasis: 300, minWidth: 0 },
  planCell: { flexGrow: 1, flexBasis: 160, minWidth: 0 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  count: { flex: 1, textAlign: 'center', fontWeight: '800' },
  centered: { textAlign: 'center' },
  card: { flexDirection: 'row', gap: spacing.compact, padding: spacing.md, borderRadius: shape.surface, borderWidth: 1, flexGrow: 1 },
  column: { flexDirection: 'column', gap: spacing.sm },
  cardText: { flex: 1, gap: spacing.xxs, minWidth: 0 },
  glyph: { width: 40, height: 40, borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: spacing.compact, alignItems: 'flex-start' },
  stepNumber: { width: 32, height: 32, borderRadius: shape.pill, alignItems: 'center', justifyContent: 'center' },
});
