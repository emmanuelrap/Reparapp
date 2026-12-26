const {test}=require('node:test'),assert=require('node:assert/strict');const {DetailsDrafts}=require('./details-drafts.ts');
test('descartar un borrador de diagnóstico no borra otra posterior',async()=>{
 const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};let raw=null;const storage={async getItem(){return raw},async setItem(k,v){raw=v},async removeItem(){raw=null}},a=new DetailsDrafts(storage),b=new DetailsDrafts(storage),before={version:1,baseVersion:1,original:'Anterior',diagnosis:'Borrador A',reason:'Motivo',pending:null},after={...before,diagnosis:'Borrador B'};
 await a.write(scope,before);await b.write(scope,after);assert.equal(await a.discardIfUnchanged(scope,before),false);assert.deepEqual(await b.read(scope),after);assert.equal(await b.discardIfUnchanged(scope,after),true);assert.equal(await b.read(scope),null);
});
