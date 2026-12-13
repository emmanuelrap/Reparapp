export type DevelopmentLogin = { identifier: string; password: string };
// No credentials in this module. Only the local development server can provide them.
export async function developmentLogin(development: boolean, mode: string, origin: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<DevelopmentLogin | null> {
  if (!development || mode !== 'supabase') return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;
    const response = await request(url.origin + '/__dev/login-defaults', { signal, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return null;
    const data = await response.json();
    return data.identifier === 'propietario.prueba@example.com' && typeof data.password === 'string' && data.password ? { identifier: data.identifier, password: data.password } : null;
  } catch { return null; }
}
