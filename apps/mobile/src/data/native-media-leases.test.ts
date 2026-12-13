import assert from 'node:assert/strict';
import test from 'node:test';
import {acquireNativeMediaLease,requireNativeMediaIdle} from './native-media-leases';
const scope={actorId:'a',businessId:'b',jobId:'j'};
test('native media cleanup waits for every same-runtime view and scopes protection',()=>{
 const a=acquireNativeMediaLease(scope,'one'),b=acquireNativeMediaLease(scope,'one');
 assert.throws(()=>requireNativeMediaIdle(scope,'one'));assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'other'));assert.doesNotThrow(()=>requireNativeMediaIdle({...scope,jobId:'other'},'one'));
 a();a();assert.throws(()=>requireNativeMediaIdle(scope,'one'));b();assert.doesNotThrow(()=>requireNativeMediaIdle(scope,'one'));
});
