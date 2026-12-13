import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaultSettings,normalizeSettings,normalizeSettingsFields,decodeSettings} from './business-settings';
import {templateMessage} from './customer-message';
const id='00000000-0000-4000-8000-000000000001';
test('settings normalize optional text without inventing contact, warranty or commercial values',()=>{
 const fields=normalizeSettingsFields({...defaultSettings(),signature:' Taller ',address:'  '});assert.equal(fields.signature,'Taller');assert.equal(fields.address,null);assert.equal(fields.include_summary_default,false);
 const request=normalizeSettings({business_id:id,operation_key:id,expected_version:0,fields});assert.equal(request.expected_version,0);
 assert.throws(()=>normalizeSettings({...request,role:'owner'}));assert.throws(()=>normalizeSettings({...request,expected_version:-1}));
});
test('templates admit only three explicit tokens; incomplete typing is recoverable but not savable',()=>{
 const fields={...defaultSettings(),template_progress:'Hola {cliente}, tu {vehiculo} está en {taller}.'};assert.deepEqual(normalizeSettingsFields(fields),fields);
 for(const value of ['{costo}','{cliente','{{cliente}}','{cliente.toString()}','}'])assert.throws(()=>normalizeSettingsFields({...fields,template_progress:value}));
 assert.equal(normalizeSettingsFields({...fields,template_progress:'Hola {clien'},false).template_progress,'Hola {clien');
 assert.throws(()=>normalizeSettingsFields({...fields,signature:'x'.repeat(201)}));assert.throws(()=>normalizeSettingsFields({...fields,include_summary_default:1}));assert.throws(()=>normalizeSettingsFields({signature:'Taller'}));
 assert.throws(()=>normalizeSettingsFields({...fields,template_progress:'{cliente}'.repeat(16)}));
});
test('configured message uses one-pass substitution, signature/contact and does not mutate historical draft data',()=>{
 const fields={...defaultSettings(),template_completed:'Hola {cliente}: {vehiculo} en {taller}.',signature:'Mecánico',contact_phone:'3111234567',address:'Dirección'};
 const message=templateMessage('completed','{vehiculo}','Auto','Taller',fields);assert.equal(message,'Hola {vehiculo}: Auto en Taller.\n\nMecánico\n3111234567\nDirección');
 assert.match(templateMessage('progress','Cliente','Auto','Taller',fields),/Te compartimos un avance/);assert.equal(fields.template_completed,'Hola {cliente}: {vehiculo} en {taller}.');
});
test('settings decoder refuses foreign scope, currency, timezone, missing normalized fields or invalid version',()=>{
 const r={business_id:id,name:'Taller',timezone:'America/Mazatlan',currency:'MXN',version:0,fields:defaultSettings()};assert.equal(decodeSettings(r,id).version,0);
 for(const patch of [{business_id:'other'},{currency:'USD'},{timezone:'not-a-zone'},{version:-1},{fields:{...r.fields,signature:' untrimmed '}}])assert.throws(()=>decodeSettings({...r,...patch},id));
});
