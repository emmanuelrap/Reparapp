import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import {ItemError} from '../domain/job-items';import {workerInvitationError,workerTeamError} from '../domain/worker-team';import {WorkerTeamService} from '../data/worker-team';
test('invitation identity mismatch gives contextual feedback without changing owner administration feedback',async()=>{
 const id='00000000-0000-4000-8000-000000000001';const service=new WorkerTeamService({} as any,async()=>null);let caught:unknown;
 try{await service.inspect(id,'ab'.repeat(32));assert.fail('expected rejection')}catch(e){caught=e;}
 assert.ok(caught instanceof ItemError);assert.equal(caught.code,'ACCESS_DENIED');assert.match(workerInvitationError(caught),/sesión/);assert.doesNotMatch(workerInvitationError(caught),/Solo un propietario/);assert.match(workerTeamError(caught),/Solo un propietario/);
 assert.equal(workerInvitationError(new ItemError('STORAGE_ERROR')),workerTeamError(new ItemError('STORAGE_ERROR')));
});
test('post-submission session change advises preserving the team or invitation intent',()=>{
 const error=new ItemError('SESSION_CHANGED');
 for(const message of [workerInvitationError(error),workerTeamError(error)]){assert.match(message,/sesión cambió/i);assert.match(message,/conserva la intención/i);assert.doesNotMatch(message,/solo un propietario/i);}
});
test('accepted invitation focus waits for the visible confirmation',()=>{
 const screen=readFileSync(new URL('./WorkerInvitationScreen.tsx',import.meta.url),'utf8');
 assert.match(screen,/if\(!confirmed\|\|loading\|\|confirmationOrigin\.current===undefined\)return/);
 assert.match(screen,/focusAttentionFeedback\(confirmationTarget\.current as unknown as HTMLElement\|null,origin,document\)/);
 assert.match(screen,/confirmationOrigin\.current=undefined;if\(alive\.current\)/);
});
