import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSeed } from './seed';
import { WorkshopReader, type WorkshopReadPort } from './workshop-read';
import { cursorForJob, priorityLabels, priorityRank, validHomeCursor } from '../domain/workshop-home';
const seed=createSeed(),member=seed.business_members.find(m=>m.role==='owner'&&m.is_active)!;
const actor=member.user_id,business=member.business_id,row=seed.jobs.find(j=>j.business_id===business)!;
const link=seed.job_vehicle_details.find(l=>l.job_id===row.id)!,day='2026-10-05';
const job={...row,status:'blocked' as const,planned_delivery_date:'2026-10-04',customer:seed.customers.find(c=>c.id===row.customer_id),vehicle_detail:{...link,vehicle:seed.vehicles.find(v=>v.id===link.vehicle_id)}};
const base=()=>({business_id:business,day,total:1,counts:{new:0,in_progress:0,blocked:1,completed:0,delivered:0,cancelled:0},priority_count:1,items:[job],next_cursor:null});
function setup(data:unknown=base(),error:{code?:string;message?:string}|null=null,authorized=true){
 let rpcCalls=0,received:unknown,receivedSignal:AbortSignal|undefined;
 const port:WorkshopReadPort={async read(table){return {data:table==='profiles'?[{id:actor,name:'Owner',username:null}]:authorized?[{...member,business:seed.businesses.find(b=>b.id===business)}]:[],error:null};},async rpc(name,request,signal){rpcCalls++;assert.equal(name,'read_workshop_home');received=request;receivedSignal=signal;return {data,error};}};
 return {reader:new WorkshopReader(port),port,inspect:()=>({rpcCalls,received,receivedSignal})};
}
test('priority overlap gives labels, one rank and no terminal priorities',()=>{
 assert.equal(priorityRank(job,day),0);assert.deepEqual(priorityLabels(job,day),['Fecha estimada vencida','Trabajo detenido']);
 assert.equal(priorityRank({...job,planned_delivery_date:null},day),1);
 assert.equal(priorityRank({...job,status:'in_progress',planned_delivery_date:day},day),2);
 assert.equal(priorityRank({...job,status:'completed',planned_delivery_date:null},day),3);
 assert.equal(priorityRank({...job,status:'new',planned_delivery_date:'2026-10-06'},day),null);
 for(const status of ['delivered','cancelled'] as const){assert.equal(priorityRank({...job,status},day),null);assert.deepEqual(priorityLabels({...job,status},day),[]);}
 const cursor=cursorForJob(job,day)!;assert.ok(validHomeCursor(cursor));
 for(const change of [{rank:0.5},{day:'2026-02-30'},{date:'2026-02-30'},{extra:1},{id:'bad'}])assert.equal(validHomeCursor({...cursor,...change}),false);
});
test('home authorizes and forwards signal; cards do not fabricate events',async()=>{
 const s=setup(),signal=new AbortController().signal;const result=await s.reader.home(actor,business,null,signal);
 assert.equal(result.total,1);assert.equal(result.items[0].vehicle.id,link.vehicle_id);assert.deepEqual(result.items[0].events,[]);
 assert.deepEqual(s.inspect(),{rpcCalls:1,received:{business_id:business,cursor:null},receivedSignal:signal});
});
test('home rejects corrupt counts, dates, duplicate cards and foreign records',async()=>{
 for(const change of [{total:2},{counts:{...base().counts,blocked:-1}},{priority_count:2},{items:[]},{items:[job,job]},{items:[{...job,business_id:actor}]},{items:[{...job,status:'delivered'}]},{items:[{...job,planned_delivery_date:'2026-02-30'}]},{next_cursor:cursorForJob(job,day)},{day:'2026-02-30'}])await assert.rejects(setup({...base(),...change}).reader.home(actor,business),{code:'INVALID_DATA'});
});
test('home keyset validates order, final key, global totals and day',async()=>{
 const items=Array.from({length:20},(_,i)=>{const id=`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`;return {...job,id,vehicle_detail:{...job.vehicle_detail,job_id:id}};});
 const next=cursorForJob(items[19],day);const payload={...base(),total:21,counts:{...base().counts,blocked:21},priority_count:21,items,next_cursor:next};
 assert.deepEqual((await setup(payload).reader.home(actor,business)).next_cursor,next);
 await assert.rejects(setup({...payload,items:[...items].reverse()}).reader.home(actor,business),{code:'INVALID_DATA'});
 await assert.rejects(setup({...payload,next_cursor:{...next,id:actor}}).reader.home(actor,business),{code:'INVALID_DATA'});
 const id='00000000-0000-4000-8000-000000000021',last={...items[0],id,vehicle_detail:{...items[0].vehicle_detail,job_id:id}};
 const s=setup({...payload,items:[last],next_cursor:null});assert.equal((await s.reader.home(actor,business,next)).items.length,1);assert.deepEqual(s.inspect().received,{business_id:business,cursor:next});
 await assert.rejects(setup({...payload,items:[last],next_cursor:null,day:'2026-10-06'}).reader.home(actor,business,next),{code:'INVALID_DATA'});
});
test('empty versus unavailable; no membership never invokes RPC',async()=>{
 const empty={...base(),total:0,priority_count:0,items:[],counts:{...base().counts,blocked:0}};assert.equal((await setup(empty).reader.home(actor,business)).total,0);
 const denied=setup(base(),null,false);await assert.rejects(denied.reader.home(actor,business),{code:'NO_ACCESS'});assert.equal(denied.inspect().rpcCalls,0);
 const absent=setup();delete absent.port.rpc;await assert.rejects(absent.reader.home(actor,business),{code:'SETUP_REQUIRED'});
 for(const [error,code] of [[{code:'PGRST202'},'SETUP_REQUIRED'],[{code:'42501'},'SETUP_REQUIRED'],[{message:'ACCESS_DENIED'},'NO_ACCESS'],[{message:'DAY_CHANGED'},'UNAVAILABLE'],[{code:'500'},'UNAVAILABLE']] as const)await assert.rejects(setup(null,error).reader.home(actor,business),{code});
 const failed=setup();failed.port.rpc=async()=>{throw Error('network');};await assert.rejects(failed.reader.home(actor,business),{code:'UNAVAILABLE'});
});
