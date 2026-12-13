import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ChunkStorage } from './chunk-storage';

test('read retries when another writer removes the generation it was reading',async()=>{
 const cells=new Map<string,string>();let pause!:()=>void,started!:()=>void;const waiting=new Promise<void>(resolve=>{started=resolve}),resume=new Promise<void>(resolve=>{pause=resolve});let hold=false;
 const storage={async getItem(key:string){if(hold&&key==='capture.old.0'){hold=false;started();await resume;}return cells.get(key)??null;},async setItem(key:string,value:string){cells.set(key,value);},async removeItem(key:string){cells.delete(key);}};
 const first=new ChunkStorage(storage,()=> 'old'),second=new ChunkStorage(storage,()=> 'new');await first.setItem('capture','original');hold=true;const reading=first.getItem('capture');await waiting;await second.setItem('capture','actualizado');pause();assert.equal(await reading,'actualizado');
});
test('read recognizes a concurrent deletion after the old chunks disappear',async()=>{
 const cells=new Map<string,string>();let pause!:()=>void,started!:()=>void;const waiting=new Promise<void>(resolve=>{started=resolve}),resume=new Promise<void>(resolve=>{pause=resolve});let hold=false;
 const storage={async getItem(key:string){if(hold&&key==='capture.old.0'){hold=false;started();await resume;}return cells.get(key)??null;},async setItem(key:string,value:string){cells.set(key,value);},async removeItem(key:string){cells.delete(key);}};
 const first=new ChunkStorage(storage,()=> 'old'),second=new ChunkStorage(storage,()=> 'other');await first.setItem('capture','original');hold=true;const reading=first.getItem('capture');await waiting;await second.removeItem('capture');pause();assert.equal(await reading,null);
});
test('repeated generation changes stop after one retry without returning partial data',async()=>{
 let reads=0;const storage={async getItem(key:string){if(key==='capture')return JSON.stringify({generation:String(++reads),count:1});return null;},async setItem(){},async removeItem(){}};
 const store=new ChunkStorage(storage,()=> 'unused');await assert.rejects(store.getItem('capture'),/Incomplete capture/);assert.equal(reads,3);
});
test('a malformed replacement manifest remains an error',async()=>{
 let reads=0;const storage={async getItem(key:string){if(key==='capture')return ++reads===1?JSON.stringify({generation:'old',count:1}):'{';return null;},async setItem(){},async removeItem(){}};
 const store=new ChunkStorage(storage,()=> 'unused');await assert.rejects(store.getItem('capture'));assert.equal(reads,2);
});
test('a manifest without a generation cannot select a similarly named chunk',async()=>{
 const storage=values();storage.map.set('capture',JSON.stringify({count:1}));storage.map.set('capture.undefined.0','datos ajenos');
 const store=new ChunkStorage(storage,()=> 'next');await assert.rejects(store.getItem('capture'),/Invalid capture manifest/);
});
import { DraftStore, emptyFields, type Draft } from '../domain/draft';
const values = () => { const map=new Map<string,string>();return {map,async getItem(k:string){return map.get(k)??null;},async setItem(k:string,v:string){map.set(k,v);},async removeItem(k:string){map.delete(k);}}; };
test('chunk journal roundtrips mixed Unicode without splitting surrogate pairs',async()=>{
  const storage=values();let n=0;const store=new ChunkStorage(storage,()=>String(++n));const text=('x😀'.repeat(4000));await store.setItem('capture:1',text);assert.equal(await store.getItem('capture:1'),text);
  assert.ok([...storage.map.values()].every(v=>Buffer.byteLength(v,'utf8')<2048));await store.removeItem('capture:1');assert.equal(await store.getItem('capture:1'),null);assert.equal(storage.map.size,0);
});
test('partial chunk failure keeps old pointer and previous capture',async()=>{
  const storage=values();let n=0;const store=new ChunkStorage(storage,()=>String(++n));await store.setItem('capture','previous');
  const write=storage.setItem;storage.setItem=async(k,v)=>{if(k.endsWith('.2.1'))throw new Error('Full');await write(k,v);};
  await assert.rejects(store.setItem('capture','x'.repeat(1000)));assert.equal(await store.getItem('capture'),'previous');
});
test('uncertain pointer commit preserves new chunks for recovery',async()=>{
  const storage=values();const store=new ChunkStorage(storage,()=> 'new');const write=storage.setItem;
  storage.setItem=async(k,v)=>{await write(k,v);if(k==='capture')throw new Error('Lost response');};
  await assert.rejects(store.setItem('capture','committed'));assert.equal(await store.getItem('capture'),'committed');
});
test('missing or malformed chunks never become an empty draft',async()=>{
  const storage=values();storage.map.set('capture',JSON.stringify({generation:'abc',count:2}));const store=new ChunkStorage(storage,()=> 'next');await assert.rejects(store.getItem('capture'));
});
test('real and demo captures stay isolated for matching actor and workshop',async()=>{
  const storage=values(),session={actor_id:'00000000-0000-4000-8000-000000000011',business_id:'00000000-0000-4000-8000-000000000001'};
  const draft:Draft={schema_version:1,...session,operation_key:'00000000-0000-4000-8000-000000000101',fields:emptyFields(),pending_request:null};
  await new DraftStore(storage,'supabase').write(session,draft);assert.equal(await new DraftStore(storage).read(session),null);assert.deepEqual(await new DraftStore(storage,'supabase').read(session),draft);
});
