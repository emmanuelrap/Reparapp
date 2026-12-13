import type { DemoSession } from './types';

export type BusinessAccess = { id: string; name: string; role: 'owner' | 'operator' };
export type AppIdentity = {
  userId: string; name: string; username: string; email: string; businesses: BusinessAccess[];
};
export type SignInInput = { identifier: string; password: string };
export interface AccessGateway {
  signIn(input: SignInInput): Promise<AppIdentity>;
  signOut(): Promise<void>;
}
export class AccessError extends Error {
  constructor(public code: 'INVALID_CREDENTIALS' | 'NO_ACCESS') { super(code); }
}
export function selectBusiness(identity: AppIdentity, businessId: string): DemoSession {
  if (!identity.businesses.some(b => b.id === businessId)) throw new AccessError('NO_ACCESS');
  return { actor_id: identity.userId, business_id: businessId };
}
