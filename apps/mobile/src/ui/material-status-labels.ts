import type {ItemFields} from '../domain/job-items';

export const materialStatusLabels:Record<ItemFields['materialStatus'],string>={pending:'Pendiente',acquired:'Conseguido',used:'Utilizado'};
