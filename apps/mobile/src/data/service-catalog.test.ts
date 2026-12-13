import test from 'node:test';import assert from 'node:assert/strict';
import {ServiceCatalog,type CatalogPort} from './service-catalog';import {catalogRequest,emptyCatalogFields,type CatalogRequest} from '../domain/service-catalog';
const id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002',scope={actorId:id,businessId:id};
const r=catalogRequest({...emptyCatalogFields(),name:'X',price:'10'},scope,'create',null,null,id);
const entry={...r,id,catalog_version:1,is_archived:false};
const good={ok:true,replayed:false,data:{entry,changed:true}};
const port=(extra:Partial<CatalogPort>={}):CatalogPort=>({async actor(){return id;},async read(){return {data:{business_id:id,role:'owner',items:[entry]},error:null};},async write(){return {data:good,error:null};},...extra});
test('catalog read validates role, tenant, metadata, uniqueness and complete bounded data',async()=>{
 assert.equal((await new ServiceCatalog(port()).read(scope)).items.length,1);
 for(const data of [{business_id:id2,role:'owner',items:[entry]},{business_id:id,role:'admin',items:[]},{business_id:id,role:'owner',items:[entry,entry]},{business_id:id,role:'owner',items:[{...entry,is_archived:null}]},{business_id:id,role:'owner',items:Array(501).fill(entry)}])await assert.rejects(new ServiceCatalog(port({async read(){return {data,error:null};}})).read(scope));
});
test('catalog confirms entire mutable snapshot before cleanup; uncertain retries use unchanged identity',async()=>{
 let calls=0;const sent:CatalogRequest[]=[];const service=new ServiceCatalog(port({async write(request){sent.push(request);if(++calls===1)throw Error('Uncertain');return {data:good,error:null};}}));
 await assert.rejects(service.write(scope,r));assert.equal((await service.write(scope,r)).entry.id,id);assert.deepEqual(sent[0],sent[1]);
 for(const data of [{...good,data:{...good.data,entry:{...entry,unit_price_cents:0}}},{...good,data:{...good.data,entry:{...entry,catalog_version:2}}},{...good,data:{...good.data,entry:{...entry,warranty_months:undefined}}},{...good,data:{...good.data,changed:false}}])await assert.rejects(new ServiceCatalog(port({async write(){return {data,error:null};}})).write(scope,r));
});
test('catalog isolates actors, sanitizes provider failures and requires correct archive/version result',async()=>{
 await assert.rejects(new ServiceCatalog(port({async actor(){return id2;}})).write(scope,r),/ACCESS_DENIED/);
 for(const [error,code] of [[{code:'PGRST202',message:'private'},'SETUP_REQUIRED'],[{code:'P0001',message:'VERSION_CONFLICT'},'VERSION_CONFLICT'],[{code:'P0001',message:'private'},'REMOTE_ERROR']] as const)await assert.rejects(new ServiceCatalog(port({async write(){return {data:null,error};}})).write(scope,r),new RegExp(code));
 const archive=catalogRequest(emptyCatalogFields(),scope,'archive',id,1,id);await assert.rejects(new ServiceCatalog(port()).write(scope,archive));
 const service=new ServiceCatalog(port({async write(){return {error:null,data:{ok:true,replayed:true,data:{entry:{...entry,catalog_version:2,is_archived:true},changed:true}}};}}));assert.equal((await service.write(scope,archive)).replayed,true);
});
test('catalog refuses responses received after the actor changes or signs out',async()=>{
 let current:string|null=id;
 const service=new ServiceCatalog(port({async actor(){return current;},async read(){current=id2;return {data:{business_id:id,role:'owner',items:[entry]},error:null};},async write(){current=null;return {data:good,error:null};}}));
 await assert.rejects(service.read(scope),{code:'SESSION_CHANGED'});
 current=id;await assert.rejects(service.write(scope,r),{code:'AUTH_REQUIRED'});
});
