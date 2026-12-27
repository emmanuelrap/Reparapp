// Crea una suscripción mensual en Mercado Pago y devuelve el enlace de pago.
// El monto sale de private.billing_prices en la base; nunca del cuerpo de la petición.
// Secretos (en Supabase, nunca en el código): MP_ACCESS_TOKEN, APP_URL.
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_URL') ?? '',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'METHOD' });
  const token = Deno.env.get('MP_ACCESS_TOKEN'), appUrl = Deno.env.get('APP_URL');
  if (!token || !appUrl) return reply(503, { error: 'NOT_CONFIGURED' });

  // Quién pide: se verifica la sesión con Supabase Auth.
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  if (!jwt) return reply(401, { error: 'AUTH_REQUIRED' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const { data: auth } = await createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!).auth.getUser(jwt);
  if (!auth?.user) return reply(401, { error: 'AUTH_REQUIRED' });

  let body: { business_id?: unknown; locations?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: 'VALIDATION_ERROR' }); }
  if (typeof body.business_id !== 'string' || !uuid.test(body.business_id) || !Number.isInteger(body.locations)) return reply(400, { error: 'VALIDATION_ERROR' });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: prepared, error } = await admin.rpc('billing_prepare_checkout', { p_actor: auth.user.id, p_business: body.business_id, p_locations: body.locations });
  if (error) return reply(error.message === 'ACCESS_DENIED' ? 403 : error.message === 'VALIDATION_ERROR' ? 400 : 500, { error: error.message === 'ACCESS_DENIED' || error.message === 'VALIDATION_ERROR' ? error.message : 'REMOTE' });

  const { checkout_id, amount_cents, locations, payer_email } = prepared as { checkout_id: string; amount_cents: number; locations: number; payer_email: string };
  const mp = await fetch('https://api.mercadopago.com/preapproval', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': checkout_id },
    body: JSON.stringify({
      reason: `Reparapp · ${locations} ${locations === 1 ? 'taller' : 'talleres'}`,
      external_reference: checkout_id,
      payer_email,
      back_url: appUrl,
      status: 'pending',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: amount_cents / 100, currency_id: 'MXN' },
    }),
  });
  if (!mp.ok) return reply(502, { error: 'PROVIDER' });
  const created = await mp.json() as { id?: string; init_point?: string };
  if (!created.id || !created.init_point) return reply(502, { error: 'PROVIDER' });
  await admin.rpc('billing_attach_preapproval', { p_checkout: checkout_id, p_preapproval: created.id });
  return reply(200, { init_point: created.init_point });
});
