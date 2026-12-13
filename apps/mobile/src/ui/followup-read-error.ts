import { WorkshopReadError, workshopErrorMessage } from '../data/workshop-read';

export function followupReadError(error: unknown) {
  return error instanceof WorkshopReadError && error.code === 'SETUP_REQUIRED'
    ? 'El seguimiento aún no está disponible. Contacta a soporte.'
    : workshopErrorMessage(error);
}
