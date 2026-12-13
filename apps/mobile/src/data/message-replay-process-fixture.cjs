const {MessageDispatchController,MessageDispatchStore}=require('./message-dispatch.ts');
const {MessageHistoryService}=require('./message-history.ts');
const id='00000000-0000-4000-8000-000000000001';
const scope={actorId:id,businessId:id,jobId:id};
const request={business_id:id,job_id:id,operation_key:id,channel:'share',phone:'',content_text:'Ficticio',artifact:null};
let raw=null,reply;
const storage={async getItem(){return raw},async setItem(_key,value){raw=value},async removeItem(){raw=null}};
const port={async rpc(_name,request){process.send({type:'prepare',operationKey:request.operation_key});return new Promise(resolve=>{reply=resolve})}};
const controller=new MessageDispatchController(new MessageDispatchStore(storage),new MessageHistoryService(port,async()=>id),scope,null);
process.on('message',async message=>{
 if(message.type==='start'){
  try{await controller.prepare({...request,operation_key:message.operationKey??id});process.send({type:'result',canOpen:controller.canOpen,phase:controller.current.phase});}
  catch(error){process.send({type:'error',message:String(error)});}
 }else if(message.type==='reply')reply(message.result);
 else if(message.type==='exit')process.exit(0);
});
process.send({type:'ready'});
