const {SettingsDrafts}=require('./business-settings.ts');
const {defaultSettings}=require('../domain/business-settings.ts');
const scope={actorId:'00000000-0000-4000-8000-000000000002',businessId:'00000000-0000-4000-8000-000000000001'};
let next=0;const waiting=new Map();
function request(method,key,value){return new Promise(resolve=>{const id=++next;waiting.set(id,resolve);process.send({type:'storage',id,method,key,value});});}
const storage={getItem:key=>request('get',key),setItem:(key,value)=>request('set',key,value),removeItem:key=>request('remove',key)};
const drafts=new SettingsDrafts(storage);
process.on('message',async message=>{
 if(message.type==='reply'){const resolve=waiting.get(message.id);waiting.delete(message.id);resolve(message.value);return;}
 if(message.type==='exit'){process.exit(0);return;}
 if(message.type!=='start')return;
 try{
  const result=message.action==='clear'?await drafts.clear(scope):await drafts.write(scope,{expectedVersion:0,fields:{...defaultSettings(),signature:'Borrador posterior'},pending:null});
  process.send({type:'result',result});
 }catch(error){process.send({type:'error',message:String(error)});}
});
process.send({type:'ready'});
