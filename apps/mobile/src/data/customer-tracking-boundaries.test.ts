import test from 'node:test';import assert from 'node:assert/strict';
import {decodeTracking} from './customer-tracking';
test('tracking accepts public names and units valid in saved estimates without relaxing privacy',()=>{
 const line={kind:'service',name:'🔧'.repeat(120),quantity_milli:1000,unit:'p'.repeat(40),unit_price_cents:100,line_total_cents:100};
 const view={business:'🏪'.repeat(120),asset:'📱'.repeat(120),status:'new',planned_delivery_date:null,as_of:'2026-10-07T12:00:00Z',expires_at:'2026-10-14T12:00:00Z',estimate:{revision:1,total_cents:100,currency:'MXN',created_at:'2026-10-07T12:00:00Z',response:null,lines:[line]}};
 assert.deepEqual(decodeTracking(view),view);
 assert.throws(()=>decodeTracking({...view,customer_phone:'private'}),{code:'INVALID_DATA'});
 assert.throws(()=>decodeTracking({...view,estimate:{...view.estimate,lines:[{...line,unit:'x'.repeat(41)}]}}),{code:'INVALID_DATA'});
 assert.throws(()=>decodeTracking({...view,estimate:{...view.estimate,lines:[{...line,line_total_cents:99}]}}),{code:'INVALID_DATA'});
});
