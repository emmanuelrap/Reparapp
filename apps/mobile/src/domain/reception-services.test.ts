import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { canonicalRequest, normalizeRequest } from './request';
import { newRequestedService, requestedServiceFromTemplate, requestedServicesFromFields, normalizeRequestedServices, validServiceDraft } from './reception-services';
const id = '00000000-0000-4000-8000-000000000001';
const request = {business_id:id,operation_key:id,customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Auto'},intake_reason:'Ruido'};
test('absent and empty requested services preserve legacy request shape and receipt hash',()=>{
  const old=normalizeRequest(request); assert.equal('requested_services' in old,false);
  assert.equal(canonicalRequest(normalizeRequest({...request,requested_services:[]})),canonicalRequest(old));
});
test('requested service copies editable template snapshot without marking performed or altering catalog',()=>{
  const t={id,business_id:id,name:'Aceite',description:null,unit_price_cents:15025,warranty_months:3,warranty_coverage:'Labor',warranty_exclusions:null};
  const f=requestedServiceFromTemplate(id,t);f.name='Aceite especial';f.price='200,50';
  const r=requestedServicesFromFields([f])[0];assert.equal(r.unit_price_cents,20050);assert.equal(r.warranty_months,3);assert.equal(t.name,'Aceite');assert.equal('service_status' in r,false);
});
test('service price unknown is distinct from zero; fields normalize and invalid price/name is actionable',()=>{
  const f={...newRequestedService(id),name:' Cambio '};assert.equal(requestedServicesFromFields([f])[0].unit_price_cents,null);
  f.price='0';assert.equal(requestedServicesFromFields([f])[0].unit_price_cents,0);
  f.price='1.001';assert.throws(()=>requestedServicesFromFields([f]),{code:'VALIDATION_ERROR',field:'requested_services.0.unit_price_cents'});
  assert.throws(()=>requestedServicesFromFields([newRequestedService(id)]),{field:'requested_services.0.name'});
});
test('requested list strictly rejects spoofed status, invalid types, tenant ids, overflow and more than twenty',()=>{
  for(const value of [null,{},[{name:'X',service_status:'performed'}],[{name:'X',business_id:id}],[{name:'X',unit_price_cents:1.5}],Array.from({length:21},()=>({name:'X'}))]) assert.throws(()=>normalizeRequestedServices(value),{code:'VALIDATION_ERROR'});
  assert.equal(normalizeRequestedServices([{name:' X ',unit_price_cents:0}])[0].name,'X');
});
test('partial draft remains valid but duplicate row identity and invalid template identity fail closed',()=>{
  const f=newRequestedService(id);f.price='not yet valid';assert.equal(validServiceDraft([f]),true);
  assert.equal(validServiceDraft([f,f]),false);assert.equal(validServiceDraft([{...f,templateId:'bad'}]),false);
});

test('compact reception price edit keeps catalog description and guarantee snapshot',()=>{
 const template={id,business_id:id,name:'Aceite',description:'Incluye filtro',unit_price_cents:15000,warranty_months:3,warranty_coverage:'Labor',warranty_exclusions:'Mal uso'};
 const row=requestedServiceFromTemplate(id,template);
 const request=requestedServicesFromFields([{...row,price:'200'}])[0];
 assert.equal(request.description,'Incluye filtro');assert.equal(request.warranty_coverage,'Labor');assert.equal(request.warranty_exclusions,'Mal uso');assert.equal(request.unit_price_cents,20000);
});
