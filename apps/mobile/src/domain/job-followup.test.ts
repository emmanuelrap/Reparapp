import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jobTransitions, normalizeFollowup, validateFollowup, isCalendarDate, workshopDay, estimatePriority, requiresTransitionReason } from './job-followup';
import type { JobStatus } from './types';
const id='00000000-0000-4000-8000-000000000001';
const base={business_id:id,job_id:id,operation_key:id,expected_job_version:3};
const context=(status:JobStatus)=>({status,receivedOn:'2026-10-01',deliveredOn:status==='delivered'?'2026-10-04':null});
const status=(s:JobStatus,reason:string|null=null,date:string|null=null)=>normalizeFollowup({...base,action:'change_status',status:s,reason,delivered_on:date});

test('all six states follow product matrix, no ordinary reopening after delivery',()=>{
 for(const from of Object.keys(jobTransitions) as JobStatus[]) for(const to of Object.keys(jobTransitions) as JobStatus[]) {
  const r=status(to,'Motivo',to==='delivered'?'2026-10-04':null);
  if(from===to||jobTransitions[from].includes(to)) assert.doesNotThrow(()=>validateFollowup(context(from),r,'2026-10-05'));
  else assert.throws(()=>validateFollowup(context(from),r,'2026-10-05'),{code:'INVALID_TRANSITION'});
 }
});
test('stopping, cancellation and explicit reopening require a reason; ordinary advance does not',()=>{
 for(const [from,to] of [['new','blocked'],['in_progress','cancelled'],['completed','in_progress'],['cancelled','new']] as [JobStatus,JobStatus][]) {
  assert.equal(requiresTransitionReason(from,to),true);
  assert.throws(()=>validateFollowup(context(from),status(to),'2026-10-05'),{field:'reason'});
 }
 assert.doesNotThrow(()=>validateFollowup(context('new'),status('in_progress'),'2026-10-05'));
});
test('calendar dates reject rollover, invalid years and timestamps',()=>{
 assert.equal(isCalendarDate('2024-02-29'),true);
 for(const d of ['2026-02-29','2026-04-31','0000-01-01','2026-10-05T00:00:00Z','05/10/2026','']) assert.equal(isCalendarDate(d),false);
});
test('manual estimate may be unset, changed or overdue; cannot predate reception or mutate closed job',()=>{
 for(const d of [null,'2026-10-02','2026-10-09']) assert.doesNotThrow(()=>validateFollowup(context('in_progress'),normalizeFollowup({...base,action:'set_estimate',planned_delivery_date:d}),'2026-10-05'));
 assert.throws(()=>validateFollowup(context('new'),normalizeFollowup({...base,action:'set_estimate',planned_delivery_date:'2026-09-30'}),'2026-10-05'),{field:'planned_delivery_date'});
 for(const s of ['delivered','cancelled'] as JobStatus[]) assert.throws(()=>validateFollowup(context(s),normalizeFollowup({...base,action:'set_estimate',planned_delivery_date:null}),'2026-10-05'),{code:'JOB_CLOSED'});
});
test('delivery requires real date, cannot predate reception, be future, or reset recorded delivery',()=>{
 assert.throws(()=>status('delivered'),{field:'delivered_on'});
 for(const date of ['2026-09-30','2026-10-06']) assert.throws(()=>validateFollowup(context('completed'),status('delivered',null,date),'2026-10-05'),{field:'delivered_on'});
 assert.throws(()=>validateFollowup(context('delivered'),status('delivered',null,'2026-10-05'),'2026-10-05'),{code:'INVALID_TRANSITION'});
 assert.throws(()=>status('completed',null,'2026-10-04'),{field:'delivered_on'});
});
test('strict payload separates date change from state, rejects spoofed actor, missing values and invalid versions',()=>{
 const good={...base,action:'set_estimate',planned_delivery_date:null};
 for(const extra of [{actor_id:id},{status:'delivered'},{expected_job_version:0},{expected_job_version:1.5},{expected_job_version:2147483647},{planned_delivery_date:undefined},{business_id:'bad'}]) assert.throws(()=>normalizeFollowup({...good,...extra}),{code:'VALIDATION_ERROR'});
 assert.equal(status('blocked','  Falta radiador  ').action,'change_status');
 assert.throws(()=>status('blocked','x'.repeat(2001)),{field:'reason'});
});
test('priority uses workshop calendar, excludes terminal states and never changes work state',()=>{
 assert.equal(workshopDay(new Date('2026-10-06T01:00:00Z'),'America/Mazatlan'),'2026-10-05');
 assert.equal(estimatePriority('in_progress','2026-10-04','2026-10-05'),'overdue');
 assert.equal(estimatePriority('blocked','2026-10-05','2026-10-05'),'today');
 for(const s of ['delivered','cancelled'] as JobStatus[]) assert.equal(estimatePriority(s,'2026-10-04','2026-10-05'),null);
 assert.equal(estimatePriority('new',null,'2026-10-05'),null);
});
test('overdue labels follow each business midnight, including leap dates and terminal exclusions',()=>{
 const now=new Date('2026-10-06T06:30:00Z'),west=workshopDay(now,'America/Mazatlan'),central=workshopDay(now,'America/Mexico_City');
 assert.equal(west,'2026-10-05');assert.equal(central,'2026-10-06');
 assert.equal(estimatePriority('completed','2026-10-05',west),'today');assert.equal(estimatePriority('completed','2026-10-05',central),'overdue');
 assert.equal(estimatePriority('new','2024-02-29','2024-03-01'),'overdue');assert.equal(estimatePriority('blocked','2026-10-07',central),null);
 for(const status of ['delivered','cancelled'] as const){assert.equal(estimatePriority(status,'2026-10-05',west),null);assert.equal(estimatePriority(status,'2026-10-05',central),null);}
});
