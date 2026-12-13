const {test}=require('node:test'),assert=require('node:assert/strict');
const {RecordDrafts,RecordDraftSession}=require('./record-drafts.ts');
const id='00000000-0000-4000-8000-000000000001';
for(const kind of ['customer','vehicle'])test(`${kind}: queued record comparisons freeze the originally selected capture`,async()=>{
 const scope={actorId:id,businessId:id,recordId:id,kind},values=new Map(),storage={async getItem(k){return values.get(k)??null},async setItem(k,v){values.set(k,v)},async removeItem(k){values.delete(k)}},store=new RecordDrafts(storage),editor=new RecordDraftSession(store);
 const fields={name:'Cliente',phone:'',address:'',description:'Equipo',brand:'',model:'',plate:'',internal_note:''},selected={version:1,expectedVersion:1,fields:{...fields},pending:null},newer={...selected,fields:{...fields,internal_note:'Otra edición'}};
 await store.write(scope,newer);const compare=store.writeIfUnchanged(scope,selected,{...selected,fields:{...fields,internal_note:'No debe guardarse'}});selected.fields.internal_note='Otra edición';assert.equal(await compare,false);assert.deepEqual(await store.read(scope),newer);
 const direct={...selected,fields:{...fields}},directDiscard=store.discardIfUnchanged(scope,direct);direct.fields.internal_note='Otra edición';assert.equal(await directDiscard,false);assert.deepEqual(await store.read(scope),newer);
 const chosen={...selected,fields:{...fields}};await editor.initialize(scope);const discard=editor.discardIfUnchanged(scope,chosen);chosen.fields.internal_note='Otra edición';assert.equal(await discard,false);assert.deepEqual(await store.read(scope),newer);
});
