import { createContext, useContext } from 'react';
import type { SignInInput } from '../domain/access';

export const AccessContext = createContext<{
  signIn(input: SignInInput): Promise<void>; mode?: 'demo' | 'supabase'; openInvite?:()=>void; openRecovery?:()=>void;
} | null>(null);
export function useAccess() {
  const value = useContext(AccessContext);
  if (!value) throw Error('Missing access provider');
  return value;
}
export type PublicRoutes = { Welcome: undefined; Login: undefined; Register:undefined };
