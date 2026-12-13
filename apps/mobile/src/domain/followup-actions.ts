import { jobTransitions, requiresTransitionReason } from './job-followup';
import type { JobStatus } from './types';

// Presentation only; the canonical transition matrix still owns permission to change state.
export type FollowupAction = { target: JobStatus; label: string; quick: boolean; confirm: boolean };
const primary: Partial<Record<JobStatus, JobStatus>> = {
  new: 'in_progress', in_progress: 'completed', blocked: 'in_progress', completed: 'delivered',
};
export function transitionAction(from: JobStatus, target: JobStatus): FollowupAction | null {
  if (!jobTransitions[from].includes(target)) return null;
  const label = target === 'blocked' ? 'Detener trabajo' : target === 'cancelled' ? 'Cancelar trabajo'
    : target === 'delivered' ? 'Registrar entrega' : target === 'completed' ? 'Terminar trabajo'
    : from === 'blocked' ? 'Continuar trabajo' : from === 'completed' || from === 'cancelled' ? 'Reabrir trabajo' : 'Iniciar trabajo';
  const confirm = target === 'delivered' || target === 'cancelled' || from === 'completed' || from === 'cancelled';
  return { target, label, confirm, quick: !confirm && !requiresTransitionReason(from, target) };
}
export function followupActions(from: JobStatus) {
  const target = primary[from];
  return { primary: target ? transitionAction(from, target) : null,
    secondary: jobTransitions[from].filter(t => t !== target).map(t => transitionAction(from, t)!) };
}
