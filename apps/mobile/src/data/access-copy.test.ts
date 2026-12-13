import assert from 'node:assert/strict';import {test} from 'node:test';
import {WorkshopReadError,workshopErrorMessage} from './workshop-read';
import {AuthClientError,authErrorMessage} from './supabase-auth';
import {ItemError} from '../domain/job-items';import {workerTeamError} from '../domain/worker-team';
test('setup and confirmation errors give human actions without technical instructions',()=>{
 const setup=workshopErrorMessage(new WorkshopReadError('SETUP_REQUIRED'));
 const team=workerTeamError(new ItemError('SETUP_REQUIRED'));
 const confirm=authErrorMessage(new AuthClientError('UNCONFIRMED'));
 assert.match(setup,/soporte/);assert.match(team,/soporte/);assert.match(confirm,/correo.*spam/);
 for(const value of [setup,team,confirm])assert.doesNotMatch(value,/Supabase|SQL|tablas/i);
 assert.notEqual(setup,workshopErrorMessage(new WorkshopReadError('UNAVAILABLE')));
 assert.notEqual(team,workerTeamError(new ItemError('ACCESS_DENIED')));
});
