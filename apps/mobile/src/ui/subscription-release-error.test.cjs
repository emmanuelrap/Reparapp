const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');

test('failed release closes dialog and does not retry checkout',async()=>{
 const text=readFileSync(path.join(__dirname,'SubscriptionScreen.tsx'),'utf8');
 const start=text.indexOf('const releaseAttempt=async()=>{'),end=text.indexOf('const active=',start);
 assert.ok(start>=0&&end>start);
 let open=true,error='',checkouts=0;
 const release=new Function('guard','pending','setBusy','setError','finish','setReceipt','setRelease','subscriptionErrorMessage','pay',text.slice(start,end)+';return releaseAttempt;')(
  {current:false},{operation_key:'ficticio'},()=>{},v=>{error=v;},async()=>{throw Error('local failure');},()=>{},v=>{open=v;},()=> 'No se pudo liberar',()=>{checkouts++;});
 await release();assert.equal(open,false);assert.equal(error,'No se pudo liberar');assert.equal(checkouts,0);
 assert.match(text,/<AttentionReadState headingId=\{headingId\} loading=\{resource.loading\} error=\{resource.error\} onRetry=\{resource.retry\}\/>/);
 assert.match(text,/\{error\?<DataState error=\{error\}\/>:null\}/);
});
