import { AccessError, type AccessGateway, type BusinessAccess, type SignInInput } from '../domain/access';
import { demoActors } from './seed';

// Public synthetic accounts, not a production credential store. See docs/access-and-onboarding.md.
export const LOCAL_TEST_PASSWORD = 'prueba123';
export const localAccounts = [
  { userId: demoActors[0].id, name: 'Propietario', username: 'propietario', email: 'propietario@taller.test' },
  { userId: demoActors[1].id, name: 'Operador', username: 'operador', email: 'operador@taller.test' },
  { userId: demoActors[2].id, name: 'Operador B', username: 'operador.b', email: 'operador.b@taller.test' },
  { userId: demoActors[3].id, name: 'Sin acceso', username: 'sin.acceso', email: 'sin.acceso@taller.test' },
  { userId: demoActors[4].id, name: 'Inactivo', username: 'inactivo', email: 'inactivo@taller.test' },
] as const;

export class LocalAccessGateway implements AccessGateway {
  constructor(private lookup: (userId: string) => Promise<BusinessAccess[]>) {}
  async signIn({ identifier, password }: SignInInput) {
    const normalized = identifier.trim().toLowerCase();
    const account = localAccounts.find(a => a.username === normalized || a.email === normalized);
    if (!account || password !== LOCAL_TEST_PASSWORD) throw new AccessError('INVALID_CREDENTIALS');
    const businesses = await this.lookup(account.userId);
    if (!businesses.length) throw new AccessError('NO_ACCESS');
    return { ...account, businesses: businesses.map(b => ({ ...b })) };
  }
  async signOut() { /* Identity is memory-only and cleared by the application. */ }
}
