import assert from 'node:assert/strict';import test from 'node:test';import {WorkshopReadError,workshopErrorMessage} from './workshop-read';
test('read failures use business-neutral wording and preserve distinct actions',()=>{
 assert.match(workshopErrorMessage(new WorkshopReadError('UNAVAILABLE')),/negocio.*conexión/);assert.match(workshopErrorMessage(new WorkshopReadError('NO_ACCESS')),/negocio.*propietario/);assert.match(workshopErrorMessage(new WorkshopReadError('NOT_FOUND')),/trabajo.*negocio/);assert.match(workshopErrorMessage(new WorkshopReadError('INVALID_DATA')),/negocio.*administrador/);assert.match(workshopErrorMessage(new WorkshopReadError('SETUP_REQUIRED')),/soporte/);assert.match(workshopErrorMessage(Error('unexpected')),/negocio/);
 for(const code of ['UNAVAILABLE','NO_ACCESS','NOT_FOUND','INVALID_DATA'] as const)assert.doesNotMatch(workshopErrorMessage(new WorkshopReadError(code)),/taller/i);
});
