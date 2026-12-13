import assert from 'node:assert/strict';
import test from 'node:test';
import {createShareRuntime} from './share-runtime.web';
import type {ShareFile} from '../domain/share-files';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'};
const file:ShareFile={bytes:new Uint8Array([137,80,78,71,13,10,26,10]),mime:'image/png',name:'resumen.png'};
// Browser capabilities are simulated. No real chooser, download or message is opened.
async function browserFixture(share:((data:ShareData)=>Promise<void>)|undefined,click:()=>void,work:(state:{created:number;revoked:number;scheduled:number})=>Promise<void>){
 const state={created:0,revoked:0,scheduled:0},restore:Array<()=>void>=[];
 function replace(target:object,key:string,value:unknown){const old=Object.getOwnPropertyDescriptor(target,key);Object.defineProperty(target,key,{configurable:true,writable:true,value});restore.push(()=>{if(old)Object.defineProperty(target,key,old);else Reflect.deleteProperty(target,key);});}
 replace(globalThis,'navigator',{share,canShare:()=>true});
 replace(globalThis,'document',{createElement:()=>({href:'',download:'',click})});
 replace(URL,'createObjectURL',()=>{state.created++;return 'blob:local-fixture';});
 replace(URL,'revokeObjectURL',()=>{state.revoked++;});
 replace(globalThis,'setTimeout',(callback:()=>void)=>{state.scheduled++;callback();return 1;});
 try{await work(state);}finally{restore.reverse().forEach(fn=>fn());}
}
test('web selector cancellation is observed without fallback download; other errors remain uncertain',async()=>{
 for(const name of ['AbortError','NotAllowedError']){
  let opened=0;
  await browserFixture(async()=>{opened++;const error=new Error('Chooser');error.name=name;throw error;},()=>assert.fail('No fallback'),async state=>{
   const result=createShareRuntime().share(scope,file);
   if(name==='AbortError')assert.equal(await result,'cancelled');else await assert.rejects(result,{name});
   assert.equal(opened,1);assert.equal(state.created,0);
  });
 }
});
test('fallback releases its temporary URL even when requesting download fails',async()=>{
 await browserFixture(undefined,()=>{throw new Error('Download unavailable');},async state=>{
  await assert.rejects(createShareRuntime().share(scope,file),/Download unavailable/);
  assert.equal(state.created,1);assert.equal(state.scheduled,1);assert.equal(state.revoked,1);
 });
});
test('fallback reports only a download request and invalid bytes block every external effect',async()=>{
 let downloads=0;
 await browserFixture(undefined,()=>{downloads++;},async state=>{
  assert.equal(await createShareRuntime().share(scope,file),'downloaded');assert.equal(downloads,1);
  await assert.rejects(createShareRuntime().share(scope,{...file,bytes:new Uint8Array(8)}),{code:'INVALID_FILE'});
  assert.equal(downloads,1);assert.equal(state.created,1);assert.equal(state.revoked,1);
 });
});
