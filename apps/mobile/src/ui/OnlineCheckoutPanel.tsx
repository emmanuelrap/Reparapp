import { useState } from 'react';
import { Linking, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { ActionButton as Button, DataState } from './components';
import { Section } from './shared';
import { maxSelfServeLocations, monthlyPrice, perLocation, pesos } from '../domain/plans';
import { onlineCheckoutMessage, type CheckoutInvoker } from '../data/online-checkout';

// Contratar con Mercado Pago: la tarjeta se escribe en la página de Mercado Pago, nunca aquí.
export function OnlineCheckoutPanel({ checkout, businessId, initialLocations = 1 }: { checkout: CheckoutInvoker; businessId: string; initialLocations?: number }) {
  const [count, setCount] = useState(Math.min(Math.max(1, initialLocations), maxSelfServeLocations));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [opened, setOpened] = useState(false);
  const total = monthlyPrice(count)!, each = perLocation(count)!;
  const pay = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { const { init_point } = await checkout({ business_id: businessId, locations: count }); await Linking.openURL(init_point); setOpened(true); }
    catch (e) { setError(onlineCheckoutMessage(e)); }
    finally { setBusy(false); }
  };
  return <Section title="Pagar con Mercado Pago">
    <Text>¿Cuántos talleres vas a administrar?</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <IconButton mode="contained-tonal" icon="minus" size={28} accessibilityLabel="Un taller menos" disabled={busy || count <= 1} onPress={() => setCount(n => n - 1)} />
      <Text variant="titleLarge" style={{ flex: 1, textAlign: 'center', fontWeight: '800' }} accessibilityLiveRegion="polite">{count} {count === 1 ? 'taller' : 'talleres'}</Text>
      <IconButton mode="contained-tonal" icon="plus" size={28} accessibilityLabel="Un taller más" disabled={busy || count >= maxSelfServeLocations} onPress={() => setCount(n => n + 1)} />
    </View>
    <Text variant="bodyLarge" style={{ textAlign: 'center' }}>{pesos(total)} al mes{count > 1 ? ` · ${pesos(each)} por taller` : ''}</Text>
    <DataState error={error} />
    <Button mode="contained" icon="credit-card-outline" loading={busy} disabled={busy} onPress={() => void pay()}>Pagar con Mercado Pago</Button>
    <Text variant="bodySmall">Se cobra cada mes en Mercado Pago y puedes cancelar desde tu cuenta de Mercado Pago. Tu plan se activa cuando Mercado Pago confirma el pago.</Text>
    {opened ? <Text variant="bodySmall" accessibilityLiveRegion="polite">Cuando termines en Mercado Pago, vuelve aquí y actualiza esta pantalla.</Text> : null}
  </Section>;
}
