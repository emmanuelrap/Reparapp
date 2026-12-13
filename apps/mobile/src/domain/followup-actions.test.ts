import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followupActions, transitionAction } from './followup-actions';
import { jobTransitions, requiresTransitionReason, normalizeFollowup, validateFollowup } from './job-followup';
import type { JobStatus } from './types';
const statuses=Object.keys(jobTransitions) as JobStatus[];
test('primary actions follow the operational sequence and direct changes require no dialog',()=>{
 for(const [from,target,label] of [['new','in_progress','Iniciar trabajo'],['in_progress','completed','Terminar trabajo'],['blocked','in_progress','Continuar trabajo']] as const){
  assert.deepEqual(followupActions(from).primary,{target,label,quick:true,confirm:false});
  const id='00000000-0000-4000-8000-000000000001';
  const request=normalizeFollowup({business_id:id,job_id:id,operation_key:id,expected_job_version:1,action:'change_status',status:target,reason:'',delivered_on:null});
  assert.doesNotThrow(()=>validateFollowup({status:from,receivedOn:'2026-10-05',deliveredOn:null},request,'2026-10-05'));
 }
 assert.deepEqual(followupActions('completed').primary,{target:'delivered',label:'Registrar entrega',quick:false,confirm:true});
});
test('secondary actions cover only canonical transitions, never guess an earlier state',()=>{
 for(const from of statuses){const actions=followupActions(from);const all=[...(actions.primary?[actions.primary]:[]),...actions.secondary];
  assert.deepEqual(all.map(a=>a.target).sort(),[...jobTransitions[from]].sort());
  assert.equal(new Set(all.map(a=>a.target)).size,all.length);
  for(const a of all)if(a.quick){assert.equal(requiresTransitionReason(from,a.target),false);assert.equal(a.confirm,false);}
 }
 assert.equal(transitionAction('in_progress','new'),null);
 assert.deepEqual(followupActions('delivered'),{primary:null,secondary:[]});
 assert.equal(followupActions('cancelled').primary,null);
});
test('detention requests reason; cancellation, delivery and reopen protect confirmation',()=>{
 assert.deepEqual(transitionAction('new','blocked'),{target:'blocked',label:'Detener trabajo',quick:false,confirm:false});
 for(const [from,to] of [['new','cancelled'],['in_progress','cancelled'],['blocked','cancelled'],['completed','cancelled'],['completed','in_progress'],['cancelled','new'],['completed','delivered']] as const){const action=transitionAction(from,to)!;assert.equal(action.quick,false);assert.equal(action.confirm,true);}
});
