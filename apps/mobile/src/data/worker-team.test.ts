import test from 'node:test';import assert from 'node:assert/strict';
import {WorkerTeamService} from './worker-team';import {TeamDrafts,type TeamDraft} from './team-drafts';
import {decodeWorkerTeam,decodeWorkerInvite,normalizeTeamRequest,workerInviteUrl,inviteBaseUrl,type TeamRequest} from '../domain/worker-team';
import type {WorkshopReadPort} from './workshop-read';
import {ItemError} from '../domain/job-items';
import {AcceptanceDrafts} from './incoming-invite';
const actor='00000000-0000-4000-8000-000000000011',biz='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',op='00000000-0000-4000-8000-000000000004';
const scope={actorId:actor,businessId:biz},token='a'.repeat(64),at='2026-10-06T12:00:00.123456+00:00';
const invite={id,business_id:biz,email:'worker@example.com',state:'pending' as const,version:1,created_at:at,expires_at:'2026-10-13T12:00:00.123456+00:00',accepted_by:null,accepted_at:null,revoked_at:null};
const member={id,business_id:biz,user_id:actor,name:'Worker',username:null,role:'operator' as const,is_active:true,version:1};
const request:TeamRequest={business_id:biz,operation_key:op,action:'invite',email:invite.email,token};
const draft:TeamDraft={schema_version:1,email:invite.email,baseUrl:'https://app.example.com/',pending:request,link:null};
function memory(){const map=new Map<string,string>();return {map,getItem:async(k:string)=>map.get(k)??null,setItem:async(k:string,v:string)=>{map.set(k,v);},removeItem:async(k:string)=>{map.delete(k);}};}
test('team RPC transport failures use a stable error for read, inspect, invite and acceptance',async()=>{
 const port={rpc:async()=>{throw new TypeError('Transport unavailable');}} as unknown as WorkshopReadPort;
 const service=new WorkerTeamService(port,async()=>actor);
 for(const run of [()=>service.read(scope),()=>service.inspect(actor,token),()=>service.write(scope,request),()=>service.accept(actor,{token,operation_key:op,name:'Worker',username:null},{inviteId:id,businessId:biz})]){
  await assert.rejects(run(),e=>e instanceof ItemError&&e.code==='REMOTE_ERROR');
 }
});
test('lost invite response retains the exact intent and confirms one receipt on replay',async()=>{
 const local=memory(),store=new TeamDrafts(local);await store.write(scope,draft);
 let calls=0,effects=0;const receipts=new Map<string,unknown>();
 const port={rpc:async(_name:string,input:Record<string,unknown>)=>{
  calls++;assert.deepEqual(input,request);
  if(!receipts.has(String(input.operation_key))){effects++;receipts.set(String(input.operation_key),{ok:true,replayed:true,data:{kind:'invite',entry:invite}});throw new TypeError('Lost response');}
  return {data:receipts.get(String(input.operation_key)),error:null};
 }} as unknown as WorkshopReadPort;
 const service=new WorkerTeamService(port,async()=>actor);
 await assert.rejects(service.write(scope,request),{code:'REMOTE_ERROR'});
 const restored=await new TeamDrafts(local).read(scope);assert.deepEqual(restored.pending,request);
 await store.confirm(scope,op,await service.write(scope,restored.pending!));
 assert.equal(effects,1);assert.equal(calls,2);assert.equal((await store.read(scope)).pending,null);assert.deepEqual((await store.read(scope)).link,{id,token});
});
test('lost acceptance response retains actor-scoped intent and confirms only its replay',async()=>{
 const local=memory(),store=new AcceptanceDrafts(local);
 const pending={request:{token,operation_key:op,name:'Worker',username:null},inviteId:id,businessId:biz};
 await store.write(actor,{schema_version:1,name:'Worker',username:'',pending,confirmed:null});
 let effects=0,calls=0;
 const receipt={ok:true,replayed:true,data:{kind:'acceptance',invite:{...invite,state:'accepted',version:2,accepted_by:actor,accepted_at:at},member}};
 const port={rpc:async(_name:string,input:Record<string,unknown>)=>{calls++;assert.deepEqual(input,pending.request);if(calls===1){effects++;throw new TypeError('Lost response');}return {data:receipt,error:null};}} as unknown as WorkshopReadPort;
 const service=new WorkerTeamService(port,async()=>actor);
 await assert.rejects(service.accept(actor,pending.request,pending),{code:'REMOTE_ERROR'});
 const restored=await new AcceptanceDrafts(local).read(actor);assert.deepEqual(restored.pending,pending);
 assert.equal((await store.read(other)).pending,null);
 await store.confirm(actor,op,await service.accept(actor,restored.pending!.request,restored.pending!));
 assert.equal(effects,1);assert.equal(calls,2);assert.equal((await store.read(actor)).pending,null);assert.deepEqual((await store.read(actor)).confirmed,{token,inviteId:id,businessId:biz});
});
test('server invitation rejections preserve their codes and do not clear acceptance capture',async()=>{
 const local=memory(),store=new AcceptanceDrafts(local),pending={request:{token,operation_key:op,name:'Worker',username:null},inviteId:id,businessId:biz};
 await store.write(actor,{schema_version:1,name:'Worker',username:'',pending,confirmed:null});
 for(const code of ['INVITE_UNAVAILABLE','EMAIL_UNCONFIRMED','ALREADY_MEMBER','USERNAME_TAKEN','WORKER_LIMIT_REACHED','SUBSCRIPTION_EXPIRED']){
  const port={rpc:async()=>({data:null,error:{code:'P0001',message:code}})} as unknown as WorkshopReadPort;
  await assert.rejects(new WorkerTeamService(port,async()=>actor).accept(actor,pending.request,pending),{code});
  assert.deepEqual((await store.read(actor)).pending,pending);
 }
});
test('team requests reject unknown scope/roles, weak tokens, noncanonical email and invalid versions',()=>{
 assert.deepEqual(normalizeTeamRequest(request),request);
 for(const patch of [{role:'owner'},{business_id:'bad'},{token:'weak'},{email:'UPPER@example.com'},{action:'activate'},{action:'deactivate',member_id:id,expected_version:0}])assert.throws(()=>normalizeTeamRequest({...request,...patch}));
});
test('team decode is scoped, unique, state-consistent and never accepts token hashes or raw tokens',()=>{
 assert.equal(decodeWorkerInvite(invite,biz).created_at,at);assert.equal(decodeWorkerTeam({business_id:biz,members:[member],invites:[invite]},biz).members.length,1);
 for(const patch of [{token},{token_hash:'private'},{business_id:other},{state:'accepted'},{state:'revoked'},{accepted_at:at},{version:0}])assert.throws(()=>decodeWorkerInvite({...invite,...patch},biz));
 assert.throws(()=>decodeWorkerTeam({business_id:biz,members:[member,member],invites:[]},biz));assert.throws(()=>decodeWorkerTeam({business_id:biz,members:[],invites:[invite,invite]},biz));
});
test('link builder keeps token in fragment, permits HTTPS and explicit private development origins only',()=>{
 const u=new URL(workerInviteUrl('https://app.example.com/base/',token));assert.equal(u.search,'');assert.equal(u.hash,'#worker-invite='+token);
 for(const base of ['http://localhost:8081/','http://192.168.2.4:8081/','http://10.0.0.2:8081/'])assert.equal(new URL(inviteBaseUrl(base)).protocol,'http:');
 for(const base of ['http://public.example.com/','javascript:alert(1)','https://user:pass@app.example.com/','https://app.example.com/?next=x','https://app.example.com/#x','file:///tmp/app'])assert.throws(()=>inviteBaseUrl(base));
});
test('service validates actor before and after RPC and confirms exact mutation, never trusts mismatched replay',async()=>{
 let current:string|null=actor,result:unknown={ok:true,replayed:true,data:{kind:'invite',entry:invite}},calls=0;
 const port={rpc:async()=>{calls++;return {data:result,error:null};}} as unknown as WorkshopReadPort;const service=new WorkerTeamService(port,async()=>current);
 assert.equal((await service.write(scope,request)).kind,'invite');assert.equal(calls,1);
 current=null;await assert.rejects(service.write(scope,request));assert.equal(calls,1);current=actor;
 result={ok:true,replayed:true,data:{kind:'invite',entry:{...invite,email:'wrong@example.com'}}};await assert.rejects(service.write(scope,request));
 await assert.rejects(service.write(scope,{...request,business_id:other}));
 const changed={rpc:async()=>{current=null;return {data:{business_id:biz,members:[],invites:[]},error:null};}} as unknown as WorkshopReadPort;await assert.rejects(new WorkerTeamService(changed,async()=>current).read(scope),{code:'SESSION_CHANGED'});
});
test('acceptance confirms matching actor, business, operator role and active access; abort does not call RPC',async()=>{
 let result:unknown={ok:true,replayed:true,data:{kind:'acceptance',invite:{...invite,state:'accepted',version:2,accepted_by:actor,accepted_at:at},member}},calls=0;
 const port={rpc:async()=>{calls++;return {data:result,error:null};}} as unknown as WorkshopReadPort;const service=new WorkerTeamService(port,async()=>actor);const accept={token,operation_key:op,name:'Worker',username:null};
 assert.equal((await service.accept(actor,accept,{inviteId:id,businessId:biz})).member.user_id,actor);
 await assert.rejects(service.accept(actor,accept,{inviteId:other,businessId:biz}));await assert.rejects(service.accept(actor,accept,{inviteId:id,businessId:other}));
 for(const patch of [{user_id:other},{role:'owner'},{business_id:other},{is_active:false}]){result={ok:true,replayed:true,data:{kind:'acceptance',invite:{...invite,state:'accepted',version:2,accepted_by:actor,accepted_at:at},member:{...member,...patch}}};await assert.rejects(service.accept(actor,accept,{inviteId:id,businessId:biz}));}
 const before=calls,abort=new AbortController();abort.abort();await assert.rejects(service.read(scope,abort.signal));assert.equal(calls,before);
});
test('protected team drafts restore exact token/key, isolate actor/business and reject forged pending state',async()=>{
 const local=memory(),store=new TeamDrafts(local);await store.write(scope,draft);assert.deepEqual((await new TeamDrafts(local).read(scope)).pending,request);
 assert.equal((await store.read({...scope,actorId:other})).pending,null);assert.equal((await store.read({...scope,businessId:other})).pending,null);
 await assert.rejects(store.write(scope,{...draft,pending:null}),{code:'OPERATION_PENDING'});await assert.rejects(store.write(scope,{...draft,email:'different@example.com'}));
 await assert.rejects(store.confirm(scope,other,{kind:'invite',entry:invite}));await assert.rejects(store.confirm(scope,op,{kind:'invite',entry:{...invite,email:'wrong@example.com'}}));
 const confirmed=await store.confirm(scope,op,{kind:'invite',entry:invite});assert.equal(confirmed.pending,null);assert.deepEqual(confirmed.link,{id,token});
});
test('uncertain storage write is recoverable, stale autosave cannot erase it; lost cleanup retains token for replay',async()=>{
 const local=memory();let fail=true;const uncertain={...local,setItem:async(k:string,v:string)=>{await local.setItem(k,v);if(fail)throw Error('lost reply');}};
 const store=new TeamDrafts(uncertain);await assert.rejects(store.write(scope,draft));fail=false;
 assert.equal((await store.read(scope)).pending?.operation_key,op);await assert.rejects(store.write(scope,{...draft,pending:null}),{code:'OPERATION_PENDING'});
 fail=true;await assert.rejects(store.confirm(scope,op,{kind:'invite',entry:invite}));fail=false;const current=await store.read(scope);assert.deepEqual(current.link,{id,token});assert.equal(current.pending,null);
});
test('conditional release preserves a later intent and does not erase confirmed link',async()=>{
 const local=memory(),store=new TeamDrafts(local);await store.write(scope,draft);await assert.rejects(store.release(scope,other));await store.release(scope,op);assert.equal((await store.read(scope)).pending,null);
 await store.write(scope,{...draft,pending:{...request,operation_key:other}});await assert.rejects(store.release(scope,op));await store.confirm(scope,other,{kind:'invite',entry:invite});const released=await store.release(scope,op);assert.deepEqual(released.link,{id,token});
 local.map.set(`worker-team-v1:${actor}:${biz}`,'{}');await assert.rejects(store.read(scope));
});
