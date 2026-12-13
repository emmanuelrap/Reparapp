import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decodeSettings,defaultSettings} from './business-settings';
const id='00000000-0000-4000-8000-000000000001';
test('settings accepts valid Unicode business names using character count',()=>{
 const record={business_id:id,name:'🔧'.repeat(120),timezone:'America/Mazatlan',currency:'MXN',version:0,fields:defaultSettings()};
 assert.equal(decodeSettings(record,id).name,record.name);
 assert.throws(()=>decodeSettings({...record,name:'🔧'.repeat(201)},id),{code:'INVALID_DATA'});
});
