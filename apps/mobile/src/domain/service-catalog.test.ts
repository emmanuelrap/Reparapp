import test from 'node:test';import assert from 'node:assert/strict';
import {catalogRequest,catalogFields,normalizeCatalogRequest,decodeCatalogEntry,emptyCatalogFields} from './service-catalog';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id};
test('catalog snapshot preserves zero/unknown, fractional cents, descriptions and warranty defaults',()=>{
 const r=catalogRequest({...emptyCatalogFields(),name:' Aceite ',price:'99,50',description:' Servicio ',warrantyMonths:'6',coverage:' Defectos '},scope,'create',null,null,id);
 assert.equal(r.name,'Aceite');assert.equal(r.unit_price_cents,9950);assert.equal(r.description,'Servicio');assert.equal(r.warranty_months,6);
 const t=decodeCatalogEntry({...r,id,catalog_version:1,is_archived:false},id);assert.equal(catalogFields(t).price,'99.5');
 assert.equal(catalogRequest({...emptyCatalogFields(),name:'X',price:''},scope,'create',null,null,id).unit_price_cents,null);
 assert.equal(catalogRequest({...emptyCatalogFields(),name:'X',price:'0'},scope,'create',null,null,id).unit_price_cents,0);
});
test('catalog rejects spoofed/immutable fields, missing snapshots, invalid versions and malformed values',()=>{
 const r=catalogRequest({...emptyCatalogFields(),name:'X'},scope,'update',id,1,id);
 for(const bad of [{...r,created_by:id},{...r,is_archived:true},{...r,name:''},{...r,unit_price_cents:1.5},{...r,warranty_months:121},{...r,expected_version:0},{...r,expected_version:2147483647},{...r,description:undefined}])assert.throws(()=>normalizeCatalogRequest(bad));
 assert.throws(()=>decodeCatalogEntry({...r,id,business_id:'wrong',catalog_version:1,is_archived:false},id));
});
test('archive/restore requests contain only identity and version; never carry edited values',()=>{
 const r=catalogRequest({...emptyCatalogFields(),name:'Unsubmitted'},scope,'archive',id,2,id);
 assert.deepEqual(Object.keys(r).sort(),['action','business_id','expected_version','operation_key','template_id']);assert.throws(()=>normalizeCatalogRequest({...r,name:'X'}));
});
