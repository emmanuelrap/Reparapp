import assert from 'node:assert/strict';import test from 'node:test';import {ItemError} from '../domain/job-items';import {workerInvitationError,workerInvitationReadError} from '../domain/worker-team';import {WorkerTeamService} from '../data/worker-team';
test('invitation transport failure is described as a read, not an unconfirmed mutation',async()=>{
 const id='00000000-0000-4000-8000-000000000001';const service=new WorkerTeamService({rpc:async()=>{throw Error('offline')}} as any,async()=>id);let caught:unknown;
 try{await service.inspect(id,'ab'.repeat(32));assert.fail('expected rejection')}catch(e){caught=e;}
 assert.ok(caught instanceof ItemError);assert.equal(caught.code,'REMOTE_ERROR');assert.match(workerInvitationReadError(caught),/consultar la invitación/);assert.doesNotMatch(workerInvitationReadError(caught),/cambio|guardado pendiente/);assert.match(workerInvitationError(caught),/cambio/);
 for(const code of ['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR','INVITE_UNAVAILABLE','EMAIL_UNCONFIRMED'])assert.equal(workerInvitationReadError(new ItemError(code)),workerInvitationError(new ItemError(code)));
});
