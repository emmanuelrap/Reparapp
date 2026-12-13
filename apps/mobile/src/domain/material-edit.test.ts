import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyItem, itemRequest, itemTotals } from './job-items';
import { fieldsFromMaterial, materialEditRequest, materialSnapshot, normalizeMaterialEdit } from './material-edit';
const id='00000000-0000-4000-8000-000000000001';
const base={business_id:id,job_id:id,item_id:id,operation_key:id,expected_item_version:1};
const {kind,templateId,saveTemplate,...fields}={...emptyItem('material'),name:'Aceite',quantity:'0,5',price:'1,01',cost:'20',note:'Conservar envase'};

test('material edit keeps identity, fractional quantity, unit prices, origin/status and independent guarantee',()=>{
  const request=materialEditRequest({...fields,materialStatus:'used',suppliedBy:'customer',store:'Refacciones',purchasedOn:'2026-10-01',warrantyMonths:'6',coverage:'Defecto',exclusions:'Mal uso'},base);
  assert.equal(request.item_id,id);assert.equal(request.quantity_milli,500);assert.equal(request.unit_price_cents,101);assert.equal(request.purchase_cost_cents,2000);
  assert.equal(request.material_status,'used');assert.equal(request.supplied_by,'customer');assert.equal(request.note,'Conservar envase');assert.equal(request.purchased_on,'2026-10-01');
  const {operation_key,save_template,...item}=itemRequest({...emptyItem('material'),...fields},id,id,id);
  const existing={...item,id,created_by:id,created_at:'2026-10-01T00:00:00Z',item_version:1};
  assert.equal(fieldsFromMaterial(existing).quantity,'0.5');assert.equal(fieldsFromMaterial(existing).cost,'20');
  assert.equal(itemTotals([existing]).total,51);assert.equal(materialSnapshot(request).unit_price_cents,101);
});
test('unknown price differs from zero, cost never adds to total, and states may be manually corrected',()=>{
  for(const materialStatus of ['pending','acquired','used'] as const){assert.equal(materialEditRequest({...fields,materialStatus},base).material_status,materialStatus);}
  assert.equal(materialEditRequest({...fields,price:''},base).unit_price_cents,null);assert.equal(materialEditRequest({...fields,price:'0'},base).unit_price_cents,0);
  assert.equal(materialEditRequest({...fields,cost:''},base).purchase_cost_cents,null);
  assert.equal(materialEditRequest({...fields,warrantyMonths:'0'},base).warranty_months,0);
});
test('material edit rejects immutable/spoofed fields, invalid dates, versions, states and numeric limits',()=>{
  const request=materialEditRequest(fields,base);
  for(const bad of [{kind:'service'},{created_by:id},{service_status:'performed'},{service_template_id:id},{item_id:'invalid'},{expected_item_version:0},
    {expected_item_version:1.5},{expected_item_version:2147483647},{quantity_milli:0},{quantity_milli:1000001},{quantity_milli:0.5},{material_status:'installed'},{supplied_by:null},
    {purchased_on:'2026-02-30'},{purchased_on:'0000-01-01'},{unit_price_cents:101.5},{purchase_cost_cents:-1},{warranty_months:121}])assert.throws(()=>normalizeMaterialEdit({...request,...bad}),{code:'VALIDATION_ERROR'});
  for(const change of [{quantity:'0'},{quantity:'1.0001'},{price:'1.001'},{cost:'1000000.01'},{unit:''},{name:' '.repeat(4)}])assert.throws(()=>materialEditRequest({...fields,...change},base),{code:'VALIDATION_ERROR'});
});
