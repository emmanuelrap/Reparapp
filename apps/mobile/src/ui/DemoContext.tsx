import { createContext, useContext } from 'react';
import type { DemoRepository } from '../data/demo-repository';
import type { DraftStore } from '../domain/draft';
import type { DemoSession } from '../domain/types';
import type { AppIdentity } from '../domain/access';

export type DemoContextValue = {
  repository: DemoRepository; drafts: DraftStore; session: DemoSession;
  identity: AppIdentity; selectWorkshop(businessId: string): void; signOut(): Promise<void>; uuid(): string;
};
export const DemoContext = createContext<DemoContextValue | null>(null);
export function useDemo() {
  const value = useContext(DemoContext);
  if (!value) throw Error('Missing demo provider');
  return value;
}
export type Routes = { Jobs: undefined; Receive: undefined; Detail: { jobId: string } };
