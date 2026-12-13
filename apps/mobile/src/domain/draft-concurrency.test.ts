import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DraftStore,emptyFields,type Draft} from './draft';
import type {KeyValueStorage} from '../data/storage';

// The stable consumer uses one store; web sessionStorage is separate per tab.
test('reception stores serialize an earlier write before conditional clear on a shared synthetic backend',{timeout:3000},async()=>{
 const values=new Map<string,string>(),trace:string[]=[];
 let release!:()=>void,entered!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const entry=new Promise<void>(resolve=>{entered=resolve;});
 const storage:KeyValueStorage={
  async getItem(key){trace.push('read');return values.get(key)??null;},
  async setItem(key,value){trace.push('write:entry');entered();await gate;values.set(key,value);trace.push('write:commit');},
  async removeItem(key){trace.push('remove');values.delete(key);},
 };
 const session={actor_id:'00000000-0000-4000-8000-000000000011',business_id:'00000000-0000-4000-8000-000000000001'};
 const capture:Draft={schema_version:1,...session,operation_key:'00000000-0000-4000-8000-000000000101',pending_request:null,fields:{...emptyFields(),name:'Synthetic earlier capture'}};
 const storeA=new DraftStore(storage,'supabase'),storeB=new DraftStore(storage,'supabase');
 trace.push('write:invoke');const writing=storeB.write(session,capture);
 let clearing:Promise<boolean>|undefined;
 try{
  await entry;
  trace.push('clear:invoke');clearing=storeA.clear(session,capture);
  // Release before awaiting clear and always drain outstanding operations.
  release();await Promise.all([writing,clearing]);
  const recovered=await storeA.read(session);
  console.log(JSON.stringify({trace,recovered:recovered?.fields.name??null}));
  assert.equal(recovered,null);
  assert.ok(trace.indexOf('write:commit')<trace.indexOf('remove'));
 }finally{
  release();await Promise.allSettled([writing,...(clearing?[clearing]:[])]);values.clear();
 }
});
