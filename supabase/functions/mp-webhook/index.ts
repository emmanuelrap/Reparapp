// Recibe los avisos de Mercado Pago. Nunca confía en el contenido del aviso: verifica la firma,
// vuelve a consultar la suscripción en la API de Mercado Pago y solo entonces la aplica.
// Secretos (en Supabase, nunca en el código): MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET.
// Desplegar con --no-verify-jwt: Mercado Pago no manda sesión de Supabase; la firma la reemplaza.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ok = () => new Response('ok', { status: 200 });
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

// Firma (confirmada en la documentación de notificaciones de Mercado Pago México):
// x-signature = "ts=...,v1=..."; v1 es HMAC-SHA256 en hex de
// "id:{data.id};request-id:{x-request-id};ts:{ts};" con la clave secreta del webhook.
// data.id sale del parámetro de la URL; si es alfanumérico va en minúsculas.
async function validSignature(req: Request, dataId: string, secret: string) {
  const parts = Object.fromEntries((req.headers.get('x-signature') ?? '').split(',').map(p => p.trim().split('=', 2)));
  const requestId = req.headers.get('x-request-id') ?? '';
  if (!parts.ts || !parts.v1) return false;
  // Si falta un valor, su par se omite del manifest (documentación de Mercado Pago).
  const manifest = (dataId ? `id:${dataId};` : '') + (requestId ? `request-id:${requestId};` : '') + `ts:${parts.ts};`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest)));
  if (expected.length !== parts.v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const token = Deno.env.get('MP_ACCESS_TOKEN'), secret = Deno.env.get('MP_WEBHOOK_SECRET');
  if (!token || !secret) return new Response('not configured', { status: 503 });
  const url = new URL(req.url);
  let body: { type?: string; topic?: string; data?: { id?: string | number } } = {};
  try { body = await req.json(); } catch { /* algunos avisos llegan solo con parámetros */ }
  const topic = url.searchParams.get('type') ?? body.type ?? body.topic ?? '';
  const rawId = url.searchParams.get('data.id') ?? String(body.data?.id ?? '');
  const dataId = /^[a-z0-9]+$/i.test(rawId) ? rawId.toLowerCase() : rawId;
  if (!dataId) return ok();
  if (!(await validSignature(req, dataId, secret))) return new Response('signature', { status: 401 });

  const api = (path: string) => fetch(`https://api.mercadopago.com${path}`, { headers: { Authorization: `Bearer ${token}` } });
  let preapprovalId: string | null = null;
  if (topic === 'subscription_preapproval') preapprovalId = rawId;
  else if (topic === 'subscription_authorized_payment') {
    const res = await api(`/authorized_payments/${encodeURIComponent(rawId)}`);
    if (!res.ok) return new Response('retry', { status: 500 });
    preapprovalId = ((await res.json()) as { preapproval_id?: string }).preapproval_id ?? null;
  } else return ok(); // otros temas no cambian el acceso

  if (!preapprovalId) return ok();
  const res = await api(`/preapproval/${encodeURIComponent(preapprovalId)}`);
  if (!res.ok) return new Response('retry', { status: 500 }); // Mercado Pago reintenta
  const preapproval = await res.json() as { id: string; status: string; next_payment_date?: string };
  // Clave del estado: un aviso repetido del mismo estado no vuelve a aplicar nada,
  // pero un cobro nuevo (otra fecha de siguiente pago) sí extiende la vigencia.
  const eventKey = `${preapproval.id}:${preapproval.status}:${preapproval.next_payment_date ?? ''}`;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await admin.rpc('billing_apply_preapproval', { p_event_key: eventKey, p_preapproval: preapproval });
  if (error) return new Response('retry', { status: 500 });
  return ok();
});
