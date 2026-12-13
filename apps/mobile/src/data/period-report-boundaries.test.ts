import test from 'node:test';
import assert from 'node:assert/strict';
import {readPeriod} from './period-report';
import {JobEstimates} from './job-estimates';
import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',business='00000000-0000-4000-8000-000000000001';
test('period report accepts the same character limits as stored services',async()=>{
 const from='2026-10-01',to='2026-10-07';
 const result={business_id:business,from,to,timezone:'America/Mazatlan',as_of:'2026-10-07T12:00:00Z',currency:'MXN',net_payments_cents:0,received_jobs:1,completed_jobs:0,cohort_balance_cents:0,cohort_without_total:0,services:[{name:'🔧'.repeat(200),unit:'á'.repeat(40),quantity_milli:1000,jobs:1}]};
 const service=new JobEstimates({rpc:async()=>({data:result,error:null})} as unknown as WorkshopReadPort,async()=>actor),scope={actorId:actor,businessId:business};
 assert.deepEqual(await readPeriod(service,scope,from,to),result);
 result.services[0].unit='🔧'.repeat(40);assert.deepEqual(await readPeriod(service,scope,from,to),result);
 result.services[0].unit='x'.repeat(41);await assert.rejects(readPeriod(service,scope,from,to),{code:'INVALID_DATA'});
 result.services[0].unit='pieza';result.services[0].name='🔧'.repeat(201);await assert.rejects(readPeriod(service,scope,from,to),{code:'INVALID_DATA'});
});
