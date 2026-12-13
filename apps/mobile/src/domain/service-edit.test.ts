import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { emptyItem, itemRequest } from './job-items';
import { normalizeServiceEdit, serviceEditRequest, fieldsFromService, selectServiceEditTemplate } from './service-edit';
const id='00000000-0000-4000-8000-000000000001';
const base={business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1,service_status:'requested' as const};
const fields={name:' Aceite ',description:'',note:'',price:'0',warrantyMonths:'3',coverage:' Mano de obra ',exclusions:''};
test('service edit snapshot preserves item identity and exact prices and guarantee, without catalog mutation',()=>{
 const r=serviceEditRequest(fields,base);assert.equal(r.name,'Aceite');assert.equal(r.unit_price_cents,0);assert.equal(r.warranty_months,3);assert.equal(r.service_status,'requested');assert.equal(r.item_id,id);
 const {operation_key,save_template,...i}=itemRequest({...emptyItem('service'),name:'Original',price:'250'},id,id,id);
 assert.equal(fieldsFromService({...i,id,created_by:id,created_at:'2026-10-05T00:00:00Z'}).price,'250');
});
test('service edits reject immutable fields, spoofed actor/status, bad version and excess decimals',()=>{
 const r=serviceEditRequest(fields,base);
 for(const change of [{created_by:id},{service_template_id:'bad'},{service_template_id:undefined},{kind:'material'},{expected_item_version:0},{expected_item_version:1.5},{service_status:'completed'}])assert.throws(()=>normalizeServiceEdit({...r,...change}),{code:'VALIDATION_ERROR'});
 assert.throws(()=>serviceEditRequest({...fields,price:'1.001'},base),{code:'VALIDATION_ERROR'});
});

test('catalog replacement copies snapshot, preserves note and identity; detach keeps values and old intents omit link',()=>{
 const template={id,business_id:id,name:'Radiador',description:'Cambiar radiador',unit_price_cents:85000,warranty_months:6,warranty_coverage:'Mano de obra',warranty_exclusions:'Mal uso'};
 const edited=selectServiceEditTemplate({...fields,note:'No llamar por la mañana'},template,id);
 assert.equal(edited.name,'Radiador');assert.equal(edited.price,'850');assert.equal(edited.description,template.description);assert.equal(edited.warrantyMonths,'6');assert.equal(edited.note,'No llamar por la mañana');
 const request=serviceEditRequest(edited,base);assert.equal(request.service_template_id,id);assert.equal(request.item_id,id);assert.equal(request.service_status,'requested');
 assert.equal(serviceEditRequest({...edited,templateId:''},base).service_template_id,null);
 assert.equal('service_template_id' in serviceEditRequest(fields,base),false);
 assert.throws(()=>selectServiceEditTemplate(fields,{...template,business_id:'00000000-0000-4000-8000-000000000002'},id),{code:'ACCESS_DENIED'});
 assert.equal(template.name,'Radiador');assert.equal(template.unit_price_cents,85000);
});
