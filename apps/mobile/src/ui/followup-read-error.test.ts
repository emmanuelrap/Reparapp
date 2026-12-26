import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {WorkshopReadError,workshopErrorMessage} from '../data/workshop-read';
import {followupReadError} from './followup-read-error';
test('followup setup read is actionable without instructions or a presumed draft',()=>{
 const result=followupReadError(new WorkshopReadError('SETUP_REQUIRED'));
 assert.match(result,/no está disponible/);assert.match(result,/soporte/);
 assert.doesNotMatch(result,/SQL|borrador|borrador|guardad/i);
});
test('network, access and invalid data keep their distinct existing causes',()=>{
 for(const code of ['UNAVAILABLE','NO_ACCESS','INVALID_DATA'] as const){const e=new WorkshopReadError(code);assert.equal(followupReadError(e),workshopErrorMessage(e));}
});
test('the panel has one read error and retains retry and pending-intention handling',()=>{
 const s=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/useRemoteResource\(load,false,followupReadError\)/);
 assert.match(s,/error=\{resource.error\} onRetry=\{resource.retry\}/);
 assert.doesNotMatch(s,/Si aún no instalaste SQL 11|Ejecuta el SQL 11/);
 assert.match(s,/await editorDrafts.write\(scope,frozen\)/);assert.match(s,/await writer.update\(scope,request\)/);
 assert.match(s,/await editorDrafts.clear\(scope,request.operation_key\)/);
});
test('local followup recovery uses a persistent retry focus target',()=>{
 const s=readFileSync(new URL('./FollowupPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/<AttentionReadState headingId=\{headingId\} loading=\{!ready&&!restoreError\}/);
 assert.match(s,/onRetry=\{\(\)=>setAttempt\(n=>n\+1\)\}/);
});
