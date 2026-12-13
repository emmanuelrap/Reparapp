const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const path=require('node:path');

test('dos procesos con la misma preparación solo reciben un permiso con replay atómico simulado',{timeout:10000},async()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null};
 const children=[0,1].map(()=>fork(path.join(__dirname,'message-replay-process-fixture.cjs'),[],{execArgv:['--import','tsx'],stdio:['ignore','ignore','ignore','ipc']}));
 let ready=0,prepares=0,timer;const results=[];
 try{
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Procesos de prueba sin respuesta')),8000);
   for(const child of children){
    child.on('error',reject);
    child.on('exit',code=>{if(results.length<2)reject(Error(`Proceso de prueba terminó antes de tiempo: ${code}`));});
    child.on('message',message=>{
     if(message.type==='error')return reject(Error(message.message));
     if(message.type==='ready'&&++ready===2)children.forEach(c=>c.send({type:'start'}));
     if(message.type==='prepare')child.send({type:'reply',result:{data:{ok:true,replayed:prepares++>0,data:entry},error:null}});
     if(message.type==='result'){results.push(message);if(results.length===2)resolve();}
    });
   }
  });
  assert.equal(prepares,2);assert.deepEqual(results.map(r=>r.canOpen).sort(),[false,true]);assert.ok(results.every(r=>r.phase==='armed'));
 }finally{clearTimeout(timer);children.forEach(c=>{if(c.connected)c.send({type:'exit'});else if(!c.killed)c.kill();});}
});

test('dos preparaciones distintas no se bloquean por la protección de replay',{timeout:10000},async()=>{
 const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 const entry={id,business_id:id,job_id:id,actor_user_id:id,created_at:'2026-10-06T12:00:00Z',channel:'share',phone:'',content_text:'Ficticio',artifact:null,outcome:'prepared',outcome_at:null};
 const children=[0,1].map(()=>fork(path.join(__dirname,'message-replay-process-fixture.cjs'),[],{execArgv:['--import','tsx'],stdio:['ignore','ignore','ignore','ipc']}));
 let ready=0,timer;const results=[],operationKeys=[];
 try{
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Procesos de prueba sin respuesta')),8000);
   children.forEach((child,index)=>{
    child.on('error',reject);
    child.on('exit',code=>{if(results.length<2)reject(Error(`Proceso de prueba terminó antes de tiempo: ${code}`));});
    child.on('message',message=>{
     if(message.type==='error')return reject(Error(message.message));
     if(message.type==='ready'&&++ready===2)children.forEach((c,i)=>c.send({type:'start',operationKey:i===0?id:other}));
     if(message.type==='prepare'){operationKeys.push(message.operationKey);child.send({type:'reply',result:{data:{ok:true,replayed:false,data:{...entry,id:index===0?id:other}},error:null}});}
     if(message.type==='result'){results.push(message);if(results.length===2)resolve();}
    });
   });
  });
  assert.deepEqual(operationKeys.sort(),[id,other]);assert.deepEqual(results.map(r=>r.canOpen),[true,true]);assert.ok(results.every(r=>r.phase==='armed'));
 }finally{clearTimeout(timer);children.forEach(c=>{if(c.connected)c.send({type:'exit'});else if(!c.killed)c.kill();});}
});
