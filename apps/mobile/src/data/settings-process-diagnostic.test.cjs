const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const path=require('node:path');
const {defaultSettings}=require('../domain/business-settings.ts');

// Diagnostic: shared non-atomic storage is not the web sessionStorage adapter.
test('ajustes en procesos separados pueden borrar un borrador posterior con almacén compartido ficticio',{timeout:10000},async()=>{
 const children=['clear','write'].map(()=>fork(path.join(__dirname,'settings-process-fixture.cjs'),[],{execArgv:['--import','tsx'],stdio:['ignore','ignore','ignore','ipc']}));
 const entries=new Map();let ready=0,delayed,writeCompleted=false,timer,seeded=false;
 try{
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Procesos de diagnóstico sin respuesta')),8000);
   children.forEach((child,index)=>{
    child.on('error',reject);
    child.on('exit',code=>{if(!writeCompleted)reject(Error(`Proceso terminó antes de tiempo: ${code}`));});
    child.on('message',m=>{
     if(m.type==='error')return reject(Error(m.message));
     if(m.type==='ready'&&++ready===2)children[0].send({type:'start',action:'clear'});
     if(m.type==='storage'){
      if(m.method==='get'){
       if(!seeded){entries.set(m.key,JSON.stringify({expectedVersion:0,fields:{...defaultSettings(),signature:'Borrador anterior'},pending:null}));seeded=true;}
       child.send({type:'reply',id:m.id,value:entries.get(m.key)??null});
      }
      if(m.method==='set'){entries.set(m.key,m.value);child.send({type:'reply',id:m.id});}
      if(m.method==='remove') {delayed=()=>{entries.delete(m.key);child.send({type:'reply',id:m.id});};children[1].send({type:'start',action:'write'});}
     }
     if(m.type==='result'&&index===1){assert.equal(entries.size,1);writeCompleted=true;delayed();}
     if(m.type==='result'&&index===0)resolve();
    });
   });
  });
  assert.equal(writeCompleted,true);assert.equal(entries.size,0);
 }finally{clearTimeout(timer);children.forEach(c=>{if(c.connected)c.send({type:'exit'});else if(!c.killed)c.kill();});}
});
