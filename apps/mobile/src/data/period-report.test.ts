import test from 'node:test';import assert from 'node:assert/strict';
import {readPeriod,validatePeriod,periodDocument} from './period-report';
import {JobEstimates} from './job-estimates';import type {WorkshopReadPort} from './workshop-read';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',scope={actorId:actor,businessId:biz};
test('cancelled period queries do not dispatch or expose late responses; transport failures allow explicit retry',async()=>{
 const from='2026-10-01',to='2026-10-07',result={business_id:biz,from,to,timezone:'America/Mazatlan',as_of:'2026-10-12T12:00:00Z',currency:'MXN',net_payments_cents:0,received_jobs:0,completed_jobs:0,cohort_balance_cents:0,cohort_without_total:0,services:[]};
 let calls=0,mode:'late'|'error'|'ready'='ready';const early=new AbortController();early.abort();const late=new AbortController();
 const service=new JobEstimates({rpc:async(_name,request,signal)=>{calls++;assert.deepEqual(request,{business_id:biz,from,to});if(mode==='error')throw new TypeError('Connection');if(mode==='late'){assert.equal(signal,late.signal);late.abort();}return {data:result,error:null};}} as WorkshopReadPort,async()=>actor);
 await assert.rejects(readPeriod(service,scope,from,to,early.signal),{code:'REMOTE_ERROR'});assert.equal(calls,0);
 mode='late';await assert.rejects(readPeriod(service,scope,from,to,late.signal),{code:'REMOTE_ERROR'});assert.equal(calls,1);
 mode='error';await assert.rejects(readPeriod(service,scope,from,to),{code:'REMOTE_ERROR'});
 mode='ready';assert.deepEqual(await readPeriod(service,scope,from,to),result);assert.equal(calls,3);
});
test('period boundaries validate real dates, order and bounded inclusive range',()=>{
 validatePeriod('2026-01-01','2026-12-31');for(const [from,to] of [['2026-02-30','2026-03-01'],['2026-10-07','2026-10-06'],['2025-01-01','2026-01-02'],['bad','bad']])assert.throws(()=>validatePeriod(from,to));
});
test('report checks returned scope/range/currency/counts/services and public PDF semantics',async()=>{
 const valid={business_id:biz,from:'2026-10-01',to:'2026-10-07',timezone:'America/Mazatlan',as_of:'2026-10-07T12:00:00Z',currency:'MXN',net_payments_cents:1000,received_jobs:2,completed_jobs:1,cohort_balance_cents:3000,cohort_without_total:1,services:[{name:'Revisión',unit:'servicio',quantity_milli:1000,jobs:1}]};let data:unknown=valid;
 const service=new JobEstimates({rpc:async()=>({data,error:null})} as unknown as WorkshopReadPort,async()=>actor);
 const r=await readPeriod(service,scope,valid.from,valid.to);assert.match(periodDocument(r).text,/no son ganancias/);
 assert.match(periodDocument(r).text,/Revisión: 1 trabajo · cantidad 1 servicio/);
 assert.match(periodDocument({...r,services:[{...r.services[0],jobs:3}]}).text,/Revisión: 3 trabajos · cantidad 1 servicio/);
 for(const patch of [{business_id:actor},{from:'2026-09-01'},{timezone:'bad'},{timezone:undefined},{currency:'USD'},{completed_jobs:-1},{services:[{name:'x',quantity_milli:0,jobs:1}]}]){data={...valid,...patch};await assert.rejects(readPeriod(service,scope,valid.from,valid.to));}
});
