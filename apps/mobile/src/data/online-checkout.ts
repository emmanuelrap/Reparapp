// Pago en línea con Mercado Pago. La app solo pide al servidor un enlace de pago: el servidor
// calcula el monto con su tabla de precios, y el acceso se activa solo cuando Mercado Pago
// confirma el cobro al servidor. Volver a la app desde Mercado Pago no activa nada.
export type CheckoutRequest = { business_id: string; locations: number };
export type CheckoutInvoker = (request: CheckoutRequest) => Promise<{ init_point: string }>;
export class OnlineCheckoutError extends Error {
  constructor(public code: 'UNAVAILABLE' | 'ACCESS_DENIED' | 'INVALID' | 'REMOTE') { super(code); }
}

const allowedHosts = ['mercadopago.com.mx', 'www.mercadopago.com.mx', 'sandbox.mercadopago.com.mx'];
// Solo se abre un enlace de pago de Mercado Pago México con https.
export function safeCheckoutUrl(raw: unknown): string {
  if (typeof raw !== 'string') throw new OnlineCheckoutError('REMOTE');
  let url: URL;
  try { url = new URL(raw); } catch { throw new OnlineCheckoutError('REMOTE'); }
  if (url.protocol !== 'https:' || !allowedHosts.includes(url.hostname) || url.username || url.password || url.port) throw new OnlineCheckoutError('REMOTE');
  return url.toString();
}

type Invoke = (name: string, options: { body: CheckoutRequest }) => Promise<{ data: unknown; error: { context?: { status?: number } } | null }>;
export function createCheckoutInvoker(invoke: Invoke): CheckoutInvoker {
  return async request => {
    let result;
    try { result = await invoke('mp-checkout', { body: request }); } catch { throw new OnlineCheckoutError('REMOTE'); }
    if (result.error) {
      const status = result.error.context?.status;
      throw new OnlineCheckoutError(status === 404 || status === 503 ? 'UNAVAILABLE' : status === 401 || status === 403 ? 'ACCESS_DENIED' : status === 400 ? 'INVALID' : 'REMOTE');
    }
    const data = result.data as { init_point?: unknown } | null;
    return { init_point: safeCheckoutUrl(data?.init_point) };
  };
}

export function onlineCheckoutMessage(error: unknown): string {
  const code = error instanceof OnlineCheckoutError ? error.code : 'REMOTE';
  return {
    UNAVAILABLE: 'El pago en línea todavía no está activo. Inténtalo más tarde.',
    ACCESS_DENIED: 'Solo el propietario puede contratar el plan de este negocio.',
    INVALID: 'Elige de 1 a 10 talleres. Para más, escríbenos.',
    REMOTE: 'No se pudo abrir el pago. Revisa tu conexión e inténtalo de nuevo; no se hizo ningún cargo.',
  }[code];
}
