const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const path=require('node:path');

// Exercises the real chunk adapter on shared fake storage, not native SecureStore.
test('separate record processes can delete a newer chunk manifest without atomic compare-and-delete',{timeout:10000},async()=>{
 const children=['discard','write'].map((_,i)=>fork(path.join(__dirname,'record-process-fixture.cjs'),[],{execArgv:['--import','tsx'],env:{...process.env,RECORD_KIND:'customer',USE_CHUNKS:'1',CHUNK_GENERATION:`new-${i}`},stdio:['ignore','ignore','ignore','ipc']}));
 const old={version:1,expectedVersion:1,fields:{name:'Cliente',phone:'',address:'',description:'Equipo',brand:'',model:'',plate:'',internal_note:''},pending:null};
 const entries=new Map();let root,ready=0,delayed,writerDone=false,timer;
 try{
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Procesos de diagnóstico sin respuesta')),8000);
   children.forEach((child,index)=>{
    child.on('error',reject);child.on('exit',code=>{if(!writerDone)reject(Error(`Proceso terminó antes de tiempo: ${code}`));});
    child.on('message',m=>{
     if(m.type==='error')return reject(Error(m.message));
     if(m.type==='ready'&&++ready===2)children[0].send({type:'start',action:'discard'});
     if(m.type==='storage'){
      if(m.method==='get'){if(!root){root=m.key;entries.set(root,JSON.stringify({generation:'old',count:1}));entries.set(root+'.old.0',JSON.stringify(old));}child.send({type:'reply',id:m.id,value:entries.get(m.key)??null});}
      if(m.method==='set'){entries.set(m.key,m.value);child.send({type:'reply',id:m.id});}
      if(m.method==='remove'){
       if(index===0&&m.key===root){delayed=()=>{entries.delete(m.key);child.send({type:'reply',id:m.id});};children[1].send({type:'start',action:'write'});}
       else{entries.delete(m.key);child.send({type:'reply',id:m.id});}
      }
     }
     if(m.type==='result'&&index===1){assert.equal(JSON.parse(entries.get(root)).generation,'new-1');assert.match(entries.get(root+'.new-1.0'),/Edición posterior/);writerDone=true;delayed();}
     if(m.type==='result'&&index===0){assert.equal(m.result,true);resolve();}
    });
   });
  });
  assert.equal(writerDone,true);assert.equal(entries.has(root),false);assert.ok(entries.has(root+'.new-1.0'));
 }finally{clearTimeout(timer);children.forEach(c=>{if(c.connected)c.send({type:'exit'});else if(!c.killed)c.kill();});}
});
