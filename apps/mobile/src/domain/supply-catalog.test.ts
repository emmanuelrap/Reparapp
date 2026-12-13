import test from 'node:test';
import assert from 'node:assert/strict';
import {applySupplyTemplate,currentSupplySelection,decodeSupplyEntry,emptySupplyFields,normalizeSupplyRequest,supplyRequest,type SupplyEntry,type SupplyRequest} from './supply-catalog';
import {emptyItem,itemRequest} from './job-items';
import {SupplyCatalog} from '../data/supply-catalog';
import {SupplyDraftStore} from '../data/supply-drafts';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000031',id='00000000-0000-4000-8000-000000000021';
const scope={actorId:actor,businessId:biz};
const request=(kind:'store'|'material'='material')=>supplyRequest({...emptySupplyFields(),name:kind==='store'?'Tienda':'Aceite',price:'139,50',cost:'0',warrantyMonths:'6'},scope,kind,'create',null,null,op);
const entry=(r=request()):SupplyEntry=>decodeSupplyEntry({...r,id,catalog_version:1,is_archived:false},biz);

test('pending picker selection must still match an active current catalog version',()=>{
 const selected=entry();
 assert.equal(currentSupplySelection(selected,[selected]),selected);
 for(const current of [{...selected,is_archived:true},{...selected,catalog_version:2},{...selected,business_id:op},{...selected,kind:'store' as const}])assert.equal(currentSupplySelection(selected,[current]),null);
 assert.equal(currentSupplySelection(selected,[]),null);
 assert.equal(currentSupplySelection(null,[selected]),null);
});

test('archived supplier is preserved in the template but omitted from a new purchase snapshot',()=>{
 const shop={...entry(request('store')),id:op};
 const part={...entry(),store_id:shop.id};
 const archived={...shop,is_archived:true,catalog_version:2};
 assert.equal(decodeSupplyEntry(part,biz).store_id,shop.id);
 const original={...emptyItem('material'),store:'Compra anterior',quantity:'2',note:'Conservar',purchasedOn:'2026-10-06'};
 const copied=applySupplyTemplate(original,part,[part,archived]);
 assert.equal(copied.store,'');assert.equal(original.store,'Compra anterior');assert.equal(part.store_id,shop.id);
 assert.equal(currentSupplySelection(shop,[archived]),null);
 const restored={...shop,catalog_version:3};assert.equal(currentSupplySelection(restored,[restored]),restored);
 assert.equal(applySupplyTemplate(original,part,[part,restored]).store,'Tienda');
});
test('store contact fields; irrelevant commercial fields not copied into shop',()=>{const r=request('store');assert.equal(r.unit,null);assert.equal(r.unit_price_cents,null);assert.equal(r.purchase_cost_cents,null);assert.equal(r.warranty_months,null);assert.equal(r.phone,null);assert.equal(r.address,null);});
test('material exact cents, zero vs unknown, required snapshot fields and limits',()=>{
 const r=request();assert.equal(r.unit_price_cents,13950);assert.equal(r.purchase_cost_cents,0);assert.deepEqual(normalizeSupplyRequest(r),r);
 for(const invalid of [{...r,unit:''},{...r,name:''},{...r,warranty_months:121},{...r,phone:'abc'},{...r,description:undefined},{...r,store_id:'bad'},{...r,unexpected:1}])assert.throws(()=>normalizeSupplyRequest(invalid));
 assert.throws(()=>supplyRequest({...emptySupplyFields(),name:'X',cost:'1.999'},scope,'material','create',null,null,op));
});
test('copy independent snapshot; preserve quantity, origin, status, note, purchase date and old item payload',()=>{
 const shop=entry(request('store'));const part={...entry(),store_id:shop.id};
 const before={...emptyItem('material'),quantity:'2.5',note:'Conservar',purchasedOn:'2026-10-06',suppliedBy:'customer' as const,materialStatus:'used' as const};
 const copied=applySupplyTemplate(before,part,[shop,part]);assert.equal(copied.store,'Tienda');assert.equal(copied.price,'139.5');assert.equal(copied.cost,'0');
 for(const k of ['quantity','note','purchasedOn','suppliedBy','materialStatus'] as const)assert.equal(copied[k],before[k]);
 const payload=itemRequest(copied,biz,id,op);assert.equal(payload.service_template_id,null);assert.equal(payload.save_template,false);assert.equal(payload.quantity_milli,2500);assert.equal(Object.hasOwn(payload,'store_id'),false);assert.equal(Object.hasOwn(payload,'material_template_id'),false);
 part.name='Changed later';assert.equal(copied.name,'Aceite');
 assert.equal(applySupplyTemplate(before,part,[{...shop,is_archived:true}]).store,'');assert.throws(()=>applySupplyTemplate(before,{...part,is_archived:true},[shop]));
});
test('decoder refuses missing/cross-scope metadata and commercial fields',()=>{
 const e=entry();for(const v of [{...e,business_id:op},{...e,catalog_version:0},{...e,unit_price_cents:undefined},{...e,kind:'other'},{...e,phone:'wrong'}])assert.throws(()=>decodeSupplyEntry(v,biz));
});
test('data boundary checks actor, role, duplicate IDs, response kind and exact snapshot before confirmation',async()=>{
 let response:unknown={business_id:biz,role:'owner',items:[entry()]};let actorId:string|null=actor;let result:unknown={ok:true,replayed:false,data:{entry:entry(),changed:true}};
 const service=new SupplyCatalog({actor:async()=>actorId,read:async()=>({data:response,error:null}),write:async()=>({data:result,error:null})});
 assert.equal((await service.read(scope)).items.length,1);assert.equal((await service.write(scope,request())).entry.name,'Aceite');
 response={business_id:biz,role:'owner',items:[entry(),entry()]};await assert.rejects(service.read(scope));
 result={ok:true,replayed:false,data:{entry:entry(request('store')),changed:true}};await assert.rejects(service.write(scope,request()));
 result={ok:true,replayed:false,data:{entry:{...entry(),purchase_cost_cents:null},changed:true}};await assert.rejects(service.write(scope,request()));
 actorId=null;await assert.rejects(service.read(scope));actorId=op;await assert.rejects(service.write(scope,request()));
});
test('catalog rejects late responses when the authenticated actor changes',async()=>{
 let current:string|null=actor;
 const service=new SupplyCatalog({actor:async()=>current,
  read:async()=>{current=op;return {data:{business_id:biz,role:'owner',items:[entry()]},error:null};},
  write:async()=>{current=op;return {data:{ok:true,replayed:false,data:{entry:entry(),changed:true}},error:null};}});
 await assert.rejects(service.read(scope),{code:'SESSION_CHANGED'});
 current=actor;await assert.rejects(service.write(scope,request()),{code:'SESSION_CHANGED'});
});
test('drafts isolate actor/business/kind, restore exact pending intent and conditional clear',async()=>{
 const data=new Map<string,string>();const drafts=new SupplyDraftStore({getItem:async k=>data.get(k)??null,setItem:async(k,v)=>{data.set(k,v);},removeItem:async k=>{data.delete(k);}});
 const s={...scope,kind:'material' as const};const d={schema_version:1 as const,templateId:null,expectedVersion:null,fields:{...emptySupplyFields(),name:'Aceite',price:'139,50',cost:'0',warrantyMonths:'6'},pending:request()};
 await drafts.write(s,d);assert.deepEqual((await drafts.read(s))?.pending,request());assert.equal(await drafts.read({...s,kind:'store'}),null);assert.equal(await drafts.read({...s,actorId:op}),null);
 await drafts.clear(s,id);assert.notEqual(await drafts.read(s),null);await drafts.clear(s,op);assert.equal(await drafts.read(s),null);
 await assert.rejects(drafts.write(s,{...d,pending:request('store') as SupplyRequest}),{code:'STORAGE_ERROR'});assert.equal(await drafts.read(s),null);
});
