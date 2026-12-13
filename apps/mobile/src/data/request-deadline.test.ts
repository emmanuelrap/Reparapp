import assert from 'node:assert/strict';
import {test} from 'node:test';
import {withRequestDeadline} from './request-deadline';
import {WorkshopReadError} from './workshop-read';
const unavailable=(e:unknown)=>e instanceof WorkshopReadError&&e.code==='UNAVAILABLE';

test('stalled transport regains control, aborts and never adopts a late result',async()=>{
 let captured:AbortSignal|undefined,finish:(n:number)=>void=()=>{};
 const result=withRequestDeadline(signal=>{captured=signal;return new Promise<number>(resolve=>{finish=resolve;});},undefined,5);
 await assert.rejects(result,unavailable);assert.equal(captured?.aborted,true);
 finish(42);await assert.rejects(result,unavailable);
});
test('cancel before dispatch makes no request; active cancellation ends even an ignoring transport',async()=>{
 const before=new AbortController();before.abort();let calls=0;
 await assert.rejects(withRequestDeadline(async()=>{calls++;return 1;},before.signal),unavailable);assert.equal(calls,0);
 const active=new AbortController();let captured:AbortSignal|undefined;
 const request=withRequestDeadline(signal=>{captured=signal;return new Promise<never>(()=>{});},active.signal);
 await Promise.resolve();active.abort();await assert.rejects(request,unavailable);assert.equal(captured?.aborted,true);
});
test('success/error dispose timer and cancellation listener without retrying or changing response',async()=>{
 const parent=new AbortController();let captured:AbortSignal|undefined,calls=0;
 const result=await withRequestDeadline(signal=>{captured=signal;calls++;return Promise.resolve({ok:true});},parent.signal,50);
 assert.deepEqual(result,{ok:true});parent.abort();assert.equal(captured?.aborted,false);assert.equal(calls,1);
 const failure=new Error('transport failure');await assert.rejects(withRequestDeadline(()=>{throw failure;}),e=>e===failure);
});
