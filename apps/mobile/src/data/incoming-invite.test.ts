import test from 'node:test';import assert from 'node:assert/strict';
import {IncomingInvites,AcceptanceDrafts,workerInviteInput,type AcceptanceDraft} from './incoming-invite';
import {WorkerSignup} from './worker-signup';
const actor='00000000-0000-4000-8000-000000000001',biz='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004',other='00000000-0000-4000-8000-000000000005';
const token='a'.repeat(64),token2='b'.repeat(64),at='2026-10-06T12:00:00.123456+00:00';
const pending={request:{token,operation_key:op,name:'Worker',username:null},inviteId:id,businessId:biz};
const draft:AcceptanceDraft={schema_version:1,name:'Worker',username:'',pending,confirmed:null};
const result={invite:{id,business_id:biz,email:'worker@example.com',state:'accepted' as const,version:2,created_at:at,expires_at:'2026-10-13T12:00:00+00:00',accepted_by:actor,accepted_at:at,revoked_at:null},member:{id,business_id:biz,user_id:actor,name:'Worker',username:null,role:'operator' as const,is_active:true,version:1}};
function memory(){const map=new Map<string,string>();return {map,getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};}
test('incoming token only accepts exact secret fragment or full token, never query, credentials or public HTTP',()=>{
 assert.equal(workerInviteInput('https://app.example.com/#worker-invite='+token),token);assert.equal(workerInviteInput('http://localhost:8081/#worker-invite='+token),token);assert.equal(workerInviteInput(token),token);
 for(const url of ['https://app.example.com/?token='+token,'https://app.example.com/#access_token='+token,'https://app.example.com/?next=x#worker-invite='+token,'https://user:secret@app.example.com/#worker-invite='+token,'http://app.example.com/#worker-invite='+token,'https://app.example.com/#worker-invite='+token+'&x=y','bad'])assert.throws(()=>workerInviteInput(url));
});
test('incoming hint survives reload; conditional cleanup preserves a later link and corrupt state fails closed',async()=>{
 const local=memory(),store=new IncomingInvites(local);await store.capture(token);assert.equal(await new IncomingInvites(local).read(),token);await store.capture(token2);assert.equal(await store.clear(token),token2);assert.equal(await store.clear(token2),null);
 local.map.set('worker-incoming-v1','{}');await assert.rejects(store.read());await assert.rejects(store.clear());
});
test('uncertain hint capture is recoverable without accepting a workshop',async()=>{
 const local=memory(),store=new IncomingInvites({...local,setItem:async(k,v)=>{await local.setItem(k,v);throw Error('lost reply');}});await assert.rejects(store.capture(token));assert.equal(await store.read(),token);
});
test('acceptance capture supports partial input, isolates identities and restores exact frozen request',async()=>{
 const local=memory(),store=new AcceptanceDrafts(local);await store.write(actor,{...draft,name:' ',username:'.',pending:null});assert.equal((await store.read(actor)).username,'.');await store.write(actor,draft);
 assert.deepEqual((await new AcceptanceDrafts(local).read(actor)).pending,pending);assert.equal((await store.read(other)).pending,null);
 await assert.rejects(store.write(actor,{...draft,pending:null}),{code:'OPERATION_PENDING'});await assert.rejects(store.write(actor,{...draft,name:'Different'}));await assert.rejects(store.release(actor,other));
});
test('acceptance confirmation binds receipt to invite, business, actor and operator active membership',async()=>{
 const store=new AcceptanceDrafts(memory());await store.write(actor,draft);
 for(const patch of [{invite:{...result.invite,id:other}},{invite:{...result.invite,business_id:other}},{invite:{...result.invite,accepted_by:other}},{member:{...result.member,user_id:other}},{member:{...result.member,role:'owner' as const}},{member:{...result.member,is_active:false}}])await assert.rejects(store.confirm(actor,op,{...result,...patch}));
 await assert.rejects(store.confirm(actor,other,result));const current=await store.confirm(actor,op,result);assert.equal(current.pending,null);assert.deepEqual(current.confirmed,{token,inviteId:id,businessId:biz});assert.deepEqual((await store.release(actor,op)).confirmed,current.confirmed);
});
test('uncertain acceptance/confirmation writes retain durable state and stale autosave cannot delete intent',async()=>{
 const local=memory();let fail=true;const store=new AcceptanceDrafts({...local,setItem:async(k,v)=>{await local.setItem(k,v);if(fail)throw Error('lost reply');}});
 await assert.rejects(store.write(actor,draft));assert.equal((await store.read(actor)).pending?.request.operation_key,op);fail=false;await assert.rejects(store.write(actor,{...draft,pending:null}),{code:'OPERATION_PENDING'});
 fail=true;await assert.rejects(store.confirm(actor,op,result));assert.equal((await store.read(actor)).confirmed?.token,token);fail=false;await store.write(actor,{...draft,pending:{...pending,request:{...pending.request,operation_key:other}}});await assert.rejects(store.release(actor,op));
});
test('malformed acceptance journals are not silently discarded',async()=>{
 const local=memory(),store=new AcceptanceDrafts(local);for(const bad of ['{}',JSON.stringify({...draft,unknown:true}),JSON.stringify({...draft,pending:{...pending,request:{...pending.request,role:'owner'}}})]){local.map.set('worker-accept-v1:'+actor,bad);await assert.rejects(store.read(actor));}
});
test('signup sends only public email/password; response does not grant identity or workshop access',async()=>{
 const calls:unknown[]=[];const service=new WorkerSignup({signUp:async input=>{calls.push(input);return {data:{user:{id:actor},session:{access_token:'fixture'}},error:null};}});
 assert.equal(await service.submit(' Worker@Example.com ','a-strong-password'),'check_email_or_sign_in');assert.deepEqual(calls,[{email:'worker@example.com',password:'a-strong-password'}]);
 for(const [email,password] of [['bad','a-strong-password'],['worker@example.com','short'],['worker@example.com','x'.repeat(129)]])await assert.rejects(service.submit(email,password),{code:'VALIDATION_ERROR'});assert.equal(calls.length,1);
});
test('signup treats provider ambiguity, weak password and throttling without automatic retries',async()=>{
 for(const [error,code] of [[{code:'weak_password'},'VALIDATION_ERROR'],[{status:429},'RATE_LIMIT'],[{code:'unexpected_failure'},'SIGNUP_UNCONFIRMED']] as const){let calls=0;const service=new WorkerSignup({signUp:async()=>{calls++;return {data:null,error};}});await assert.rejects(service.submit('worker@example.com','a-strong-password'),{code});assert.equal(calls,1);}
 let calls=0;await assert.rejects(new WorkerSignup({signUp:async()=>{calls++;throw Error('network');}}).submit('worker@example.com','a-strong-password'));assert.equal(calls,1);
});
