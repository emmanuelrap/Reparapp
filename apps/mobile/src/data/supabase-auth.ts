import type { SignInInput } from '../domain/access';
import {withRequestDeadline} from './request-deadline';

export type AuthPerson = { id: string; email?: string };
type AuthIssue = { code?: string; status?: number };
export interface AuthPort {
  signInWithPassword(input: { email: string; password: string }): Promise<{
    data: { user: AuthPerson | null }; error: AuthIssue | null;
  }>;
  getSession(): Promise<{ data: { session: unknown | null }; error: AuthIssue | null }>;
  getUser(): Promise<{ data: { user: AuthPerson | null }; error: AuthIssue | null }>;
  signOut(options: { scope: 'local' }): Promise<{ error: AuthIssue | null }>;
}
export class AuthClientError extends Error {
  constructor(public code: 'EMAIL_REQUIRED' | 'CREDENTIALS' | 'UNCONFIRMED' | 'RATE_LIMIT' | 'UNAVAILABLE') {
    super(code);
  }
}
export function authErrorMessage(error: unknown): string {
  if (!(error instanceof AuthClientError)) return 'No se pudo completar el acceso. Revisa tu conexión e intenta de nuevo.';
  return {
    EMAIL_REQUIRED: 'Escribe un correo válido y tu contraseña. El nombre de usuario todavía no sirve para iniciar sesión.',
    CREDENTIALS: 'Revisa tu correo y contraseña.',
    UNCONFIRMED: 'Confirma el correo de tu cuenta. Revisa tu bandeja de entrada y la carpeta de spam.',
    RATE_LIMIT: 'Se hicieron demasiados intentos. Espera unos minutos antes de volver a intentar.',
    UNAVAILABLE: 'No se pudo completar el acceso. Revisa tu conexión e intenta de nuevo.',
  }[error.code];
}
function mappedError(error: AuthIssue): AuthClientError {
  if (error.code === 'invalid_credentials') return new AuthClientError('CREDENTIALS');
  if (error.code === 'email_not_confirmed') return new AuthClientError('UNCONFIRMED');
  if (error.status === 429) return new AuthClientError('RATE_LIMIT');
  return new AuthClientError('UNAVAILABLE');
}

// Authentication only: a verified Auth person is NOT a workshop membership.
export class SupabaseAuthService {
  constructor(private auth: AuthPort, private readTimeoutMs = 30000) {}
  async signIn({ identifier, password }: SignInInput): Promise<AuthPerson> {
    const email = identifier.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) throw new AuthClientError('EMAIL_REQUIRED');
    try {
      const { data, error } = await this.auth.signInWithPassword({ email, password });
      if (error) throw mappedError(error);
      if (!data.user) throw new AuthClientError('UNAVAILABLE');
      return { id: data.user.id, email: data.user.email };
    } catch (error) {
      throw error instanceof AuthClientError ? error : new AuthClientError('UNAVAILABLE');
    }
  }
  async restore(): Promise<AuthPerson | null> {
    try {
      const stored = await withRequestDeadline(()=>this.auth.getSession(),undefined,this.readTimeoutMs);
      if (stored.error) throw mappedError(stored.error);
      if (!stored.data.session) return null;
      // Never render an identity taken only from persisted session data.
      const { data, error } = await withRequestDeadline(()=>this.auth.getUser(),undefined,this.readTimeoutMs);
      if (error?.status === 401 || error?.status === 403 || (!error && !data.user)) {
        const cleared = await withRequestDeadline(()=>this.auth.signOut({ scope: 'local' }),undefined,this.readTimeoutMs);
        if (cleared.error) throw mappedError(cleared.error);
        return null;
      }
      if (error) throw mappedError(error);
      return data.user ? { id: data.user.id, email: data.user.email } : null;
    } catch (error) {
      throw error instanceof AuthClientError ? error : new AuthClientError('UNAVAILABLE');
    }
  }
  async signOut(): Promise<void> {
    try {
      const { error } = await withRequestDeadline(()=>this.auth.signOut({ scope: 'local' }),undefined,this.readTimeoutMs);
      if (error) throw mappedError(error);
    } catch (error) {
      throw error instanceof AuthClientError ? error : new AuthClientError('UNAVAILABLE');
    }
  }
}
