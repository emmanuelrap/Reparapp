import { DomainError } from '../domain/types';

export function readDataConfig(mode?: string, url?: string, key?: string) {
  if (mode === 'demo') return { mode: 'demo' as const };
  if (mode !== 'supabase' || !url || !key?.startsWith('sb_publishable_')) {
    throw new DomainError('CONFIGURATION_ERROR');
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw Error();
  } catch { throw new DomainError('CONFIGURATION_ERROR'); }
  return { mode: 'supabase' as const, url, publishableKey: key };
}
