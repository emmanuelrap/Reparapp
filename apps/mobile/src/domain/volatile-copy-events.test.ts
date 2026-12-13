import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createVolatileCopyEvents} from './volatile-copy-events';

test('copy notifications are scoped by store and unsubscribing one listener keeps the others',()=>{
 const events=createVolatileCopyEvents<object>(),first={},second={};let a=0,b=0,other=0;
 const stopA=events.subscribe(first,()=>a++),stopB=events.subscribe(first,()=>b++),stopOther=events.subscribe(second,()=>other++);
 events.notify(first);assert.deepEqual([a,b,other],[1,1,0]);stopA();events.notify(first);events.notify(second);assert.deepEqual([a,b,other],[1,2,1]);stopB();stopOther();events.notify(first);events.notify(second);assert.deepEqual([a,b,other],[1,2,1]);
});
test('duplicate callbacks and repeated unsubscribe do not remove newer subscriptions',()=>{
 const events=createVolatileCopyEvents<object>(),store={};let calls=0;const callback=()=>calls++;
 const first=events.subscribe(store,callback),second=events.subscribe(store,callback);events.notify(store);assert.equal(calls,2);first();events.notify(store);assert.equal(calls,3);second();
 const newer=events.subscribe(store,callback);first();second();events.notify(store);assert.equal(calls,4);newer();
});
