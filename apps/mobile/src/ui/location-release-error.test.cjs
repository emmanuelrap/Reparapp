const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');

test('failed local release closes dialog without retrying the location write',async()=>{
 const text=readFileSync(path.join(__dirname,'BusinessLocationsScreen.tsx'),'utf8');
 const start=text.indexOf('const clear=async()=>{'),end=text.indexOf('return <Page>',start);
 assert.ok(start>=0&&end>start);
 let open=true,error='',writes=0;
 const clear=new Function('guard','intention','setBusy','setError','journal','scope','alive','setPending','setRelease','resource','lifecycle','locationError','save',text.slice(start,end)+';return clear;')(
  {current:false},{operation_key:'ficticio'},()=>{},v=>{error=v;},{clear:async()=>{throw Error('local failure');}},{actorId:'a',businessId:'b'}, {current:true},()=>{},v=>{open=v;},{retry(){}},{retry(){}},()=> 'No se pudo liberar',()=>{writes++;});
 await clear();assert.equal(open,false);assert.equal(error,'No se pudo liberar');assert.equal(writes,0);
 assert.match(text,/<AttentionReadState headingId=\{headingId\} loading=\{resource.loading\} error=\{resource.error\} onRetry=\{resource.retry\}\/>/);
 assert.match(text,/\{error\?<DataState error=\{error\}\/>:null\}/);
});
