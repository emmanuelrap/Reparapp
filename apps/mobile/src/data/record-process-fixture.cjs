const {RecordDrafts}=require('./record-drafts.ts');
const id='00000000-0000-4000-8000-000000000001';
const scope={actorId:id,businessId:id,recordId:id,kind:process.env.RECORD_KIND};
const fields={name:'Cliente',phone:'',address:'',description:'Equipo',brand:'',model:'',plate:'',internal_note:''};
const old={version:1,expectedVersion:1,fields,pending:null};
let sequence=0;const waiting=new Map();
function request(method,key,value){return new Promise(resolve=>{const id=++sequence;waiting.set(id,resolve);process.send({type:'storage',id,method,key,value});});}
const raw={getItem:key=>request('get',key),setItem:(key,value)=>request('set',key,value),removeItem:key=>request('remove',key)};
const storage=process.env.USE_CHUNKS?new (require('./chunk-storage.ts').ChunkStorage)(raw,()=>process.env.CHUNK_GENERATION):raw;
const store=new RecordDrafts(storage);
process.on('message',async message=>{
 if(message.type==='reply'){const resolve=waiting.get(message.id);waiting.delete(message.id);resolve(message.value);return;}
 if(message.type==='exit'){process.exit(0);return;}
 if(message.type!=='start')return;
 try{const result=message.action==='discard'?await store.discardIfUnchanged(scope,old):await store.write(scope,{...old,fields:{...fields,internal_note:'Edición posterior'}});process.send({type:'result',result});}
 catch(error){process.send({type:'error',message:String(error)});}
});
process.send({type:'ready'});
