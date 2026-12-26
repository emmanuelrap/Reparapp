const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');

test('switching invitation account suppresses duplicate signouts and allows retry',async()=>{
 const text=readFileSync(path.join(__dirname,'WorkerInvitationScreen.tsx'),'utf8');
 const helperStart=text.indexOf('const preserveDraft=async()=>{'),helperEnd=text.indexOf('const exit=',helperStart),start=text.indexOf('const switchAccount=async()=>{'),end=text.indexOf('const confirmed=',start);
 assert.ok(helperStart>=0&&helperEnd>helperStart&&start>helperEnd&&end>start);
 let rejectFirst,calls=0,error='',switching=false,saves=0;
 const deferred=new Promise((_,reject)=>{rejectFirst=reject;});
 const run=new Function('lock','autosave','setBusy','setSwitching','setError','draft','drafts','person','preview','setDraftError','workerInvitationError','signOut','alive',text.slice(helperStart,helperEnd)+text.slice(start,end)+';return switchAccount;')(
  {current:false},{current:null},()=>{},v=>{switching=v;},v=>{error=v;},{name:'Borrador',pending:null},{async write(){saves++;}},{id:'actor'},null,()=>{},()=>'',()=>{calls++;return calls===1?deferred:Promise.resolve();},{current:true});
 const first=run(),duplicate=run();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1);assert.equal(saves,1);assert.equal(switching,true);
 rejectFirst(Error('fictitious'));await Promise.all([first,duplicate]);assert.equal(switching,false);assert.match(error,/No se confirmó/);
 await run();assert.equal(calls,2);assert.equal(error,'');
 assert.match(text,/<Button disabled=\{busy\} loading=\{switching\} onPress=\{\(\)=>void switchAccount\(\)\}>Usar otra cuenta<\/Button>/);
 assert.match(text,/<Button mode="contained" disabled=\{busy\} loading=\{accepting\} onPress=\{\(\)=>void accept\(\)\}>/);
});

test('switching does not sign out if the editable capture cannot be preserved',async()=>{
 const text=readFileSync(path.join(__dirname,'WorkerInvitationScreen.tsx'),'utf8');const helperStart=text.indexOf('const preserveDraft=async()=>{'),helperEnd=text.indexOf('const exit=',helperStart),start=text.indexOf('const switchAccount=async()=>{'),end=text.indexOf('const confirmed=',start);
 let calls=0,error='',switching=false;
 const run=new Function('lock','autosave','setBusy','setSwitching','setError','draft','drafts','person','preview','setDraftError','workerInvitationError','signOut','alive',text.slice(helperStart,helperEnd)+text.slice(start,end)+';return switchAccount;')(
  {current:false},{current:null},()=>{},v=>{switching=v;},()=>{},{name:'Borrador',pending:null},{async write(){throw Error('storage');}},{id:'actor'},null,v=>{error=v;},()=> 'No se pudo conservar',async()=>{calls++;},{current:true});
 await run();assert.equal(calls,0);assert.equal(switching,false);assert.equal(error,'No se pudo conservar');
});

test('closing an invitation preserves the current draft before leaving',async()=>{
 const text=readFileSync(path.join(__dirname,'WorkerInvitationScreen.tsx'),'utf8');const start=text.indexOf('const preserveDraft=async()=>{'),end=text.indexOf('const switchAccount=',start);
 assert.ok(start>=0&&end>start);const js=text.slice(start,end).replace('(expected:string)','(expected)');
 for(const fail of [false,true]){
  let closed=0,saved=0,draftError='';
  const exit=new Function('lock','autosave','setBusy','setError','draft','drafts','person','preview','setDraftError','workerInvitationError','onClose','alive',js+';return exit;')(
   {current:false},{current:null},()=>{},()=>{},{name:'Actual',pending:null},{async write(){saved++;if(fail)throw Error('storage');}},{id:'actor'},null,v=>{draftError=v;},()=> 'No se pudo conservar',async()=>{closed++;},{current:true});
  await exit('ficticio');assert.equal(saved,1);assert.equal(closed,fail?0:1);assert.equal(draftError,fail?'No se pudo conservar':'');
 }
});

test('an already accepted invitation can open without writing a non-editable capture',async()=>{
 const text=readFileSync(path.join(__dirname,'WorkerInvitationScreen.tsx'),'utf8');const start=text.indexOf('const preserveDraft=async()=>{'),end=text.indexOf('const switchAccount=',start);
 const js=text.slice(start,end).replace('(expected:string)','(expected)');let closed=0,writes=0;
 const exit=new Function('lock','autosave','setBusy','setError','draft','drafts','person','preview','setDraftError','workerInvitationError','onClose','alive',js+';return exit;')(
  {current:false},{current:null},()=>{},()=>{},{name:'Ya confirmado',pending:null},{async write(){writes++;throw Error('storage');}},{id:'actor'},{invite:{state:'accepted',accepted_by:'actor'}},()=>{},()=>'',async()=>{closed++;},{current:true});
 await exit('ficticio');assert.equal(writes,0);assert.equal(closed,1);
});
