const {catalogRequest,emptyCatalogFields}=require('../domain/service-catalog.ts');const test=require('node:test'),assert=require('node:assert/strict'),{CatalogDraftStore}=require('./catalog-drafts.ts');
test('catalog instances serialize conditional cleanup and a later capture in one runtime',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',scope={actorId:actor,businessId:actor};const op1=actor,op2='00000000-0000-4000-8000-000000000002',fields={...emptyCatalogFields(),name:'Servicio'};const make=op=>({schema_version:1,templateId:null,expectedVersion:null,fields,pending:catalogRequest(fields,scope,'create',null,null,op)}),first=make(op1),second=make(op2);
 let raw=null,block=false,release,observed;const paused=new Promise(r=>{observed=r}),resume=new Promise(r=>{release=r});
 const storage={async getItem(){const captured=raw;if(block){observed();await resume}return captured},async setItem(k,v){raw=v},async removeItem(){raw=null}};
 const one=new CatalogDraftStore(storage),two=new CatalogDraftStore(storage);await one.write(scope,first);block=true;const clearing=one.clear(scope,op1);await paused;let wrote=false;const writing=two.write(scope,second).then(()=>{wrote=true});
 await new Promise(r=>setTimeout(r,30));assert.equal(wrote,false);block=false;release();await clearing;await writing;assert.deepEqual(JSON.parse(raw),second);
});
