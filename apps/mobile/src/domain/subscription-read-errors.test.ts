import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as subscriptions from './subscriptions';

const readMessage = (error: unknown) => {
  const formatter = (subscriptions as unknown as {
    subscriptionReadErrorMessage?: (error: unknown) => string;
  }).subscriptionReadErrorMessage ?? subscriptions.subscriptionErrorMessage;
  return formatter(error);
};

test('subscription query errors request a fresh read without promising an attempt', () => {
  const expected = 'No se pudo consultar la suscripción. Vuelve a consultar para obtener información vigente.';
  for (const error of [undefined, null, new Error('unknown'), new subscriptions.SubscriptionError('REMOTE_ERROR'), new subscriptions.SubscriptionError('INVALID_DATA')]) {
    assert.equal(readMessage(error), expected);
    assert.doesNotMatch(readMessage(error), /intento|pago|cargo|conservamos/i);
  }
});
test('query access, setup and local recovery causes retain their exact messages', () => {
  const expected = {
    ACCESS_DENIED: 'Solo el propietario autorizado puede administrar esta suscripción.',
    SETUP_REQUIRED: 'La suscripción todavía no está disponible. Consulta al administrador.',
    STORAGE_ERROR: 'No pudimos recuperar o guardar el intento en este dispositivo. No se inició un intento nuevo.',
  };
  for (const [code, message] of Object.entries(expected)) {
    const error = new subscriptions.SubscriptionError(code);
    assert.equal(readMessage(error), message);
    assert.equal(subscriptions.subscriptionErrorMessage(error), message);
  }
});
test('operational payment/release formatter keeps recovery promises and typed rejection', () => {
  assert.equal(subscriptions.subscriptionErrorMessage(new Error('unknown')), 'No se pudo confirmar la operación. Conservamos el intento para volver a comprobarlo.');
  assert.equal(subscriptions.subscriptionErrorMessage(new subscriptions.SubscriptionError('REMOTE_ERROR')), 'No se pudo confirmar la operación. Conservamos el intento para volver a comprobarlo.');
  assert.equal(subscriptions.subscriptionErrorMessage(new subscriptions.SubscriptionError('INVALID_DATA')), 'La respuesta no coincide con tu solicitud. Conservamos el intento para comprobarlo.');
  assert.equal(subscriptions.subscriptionErrorMessage(new subscriptions.SubscriptionError('ACTIVE_PLAN_CHANGE')), 'Puedes renovar tu plan actual. El cambio de plan durante una vigencia activa todavía no está disponible.');
});
test('screen uses query formatter only for the read hook and keeps operational routing', () => {
  const text = readFileSync(new URL('../ui/SubscriptionScreen.tsx', import.meta.url), 'utf8');
  assert.match(text, /useRemoteResource\(load,false,subscriptionReadErrorMessage\)/);
  assert.match(text, /setError\(confirmed\?.*?:subscriptionErrorMessage\(e\)\)/);
  assert.match(text, /setRelease\(false\);setError\(subscriptionErrorMessage\(e\)\)/);
  assert.match(text, /<AttentionReadState headingId=\{headingId\} loading=\{resource.loading\} error=\{resource.error\} onRetry=\{resource.retry\}/);assert.match(text, /onPress=\{\(\)=>\{if\(Platform.OS==='web'\)saveOrigin.current=document.activeElement;void pay\(\);\}\}/);
});
