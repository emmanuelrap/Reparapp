import assert from 'node:assert/strict';
import test from 'node:test';
import {createDocumentRuntime} from './document-runtime.web';
import {createExportRuntime} from './export-runtime.web';
import type {PdfFile} from './document-pdf';
import type {BusinessExport} from './business-report';
const id='00000000-0000-4000-8000-000000000001',scope={actorId:id,businessId:id,jobId:id};
const file:PdfFile={name:'recepcion.pdf',mime:'application/pdf',bytes:new Uint8Array([37,80,68,70,45,49,46,55])};
const snapshot:BusinessExport={format:'work-records-v1',business_id:id,exported_at:'2026-10-12T12:00:00Z',sections:Object.fromEntries(['customers','assets','jobs','job_assets','items','payments','claims','estimates','estimate_responses'].map(name=>[name,[]]))};
// Simulated DOM and timers: no download, chooser, file or message is created.
async function browserFixture(fail:'create'|'click'|null,work:(state:{created:number;revoked:number;clicked:number})=>Promise<void>){
 const state={created:0,revoked:0,clicked:0},restore:Array<()=>void>=[];
 function replace(target:object,key:string,value:unknown){const old=Object.getOwnPropertyDescriptor(target,key);Object.defineProperty(target,key,{configurable:true,writable:true,value});restore.push(()=>{if(old)Object.defineProperty(target,key,old);else Reflect.deleteProperty(target,key);});}
 replace(globalThis,'document',{createElement:()=>{if(fail==='create')throw new Error('Download unavailable');return {href:'',download:'',click(){state.clicked++;if(fail==='click')throw new Error('Download unavailable');}};}});
 replace(URL,'createObjectURL',()=>{state.created++;return 'blob:local-fixture';});replace(URL,'revokeObjectURL',()=>{state.revoked++;});
 replace(globalThis,'setTimeout',(callback:()=>void)=>{callback();return 1;});
 try{await work(state);}finally{restore.reverse().forEach(fn=>fn());}
}
test('PDF failure before or during download request still releases its temporary URL',async()=>{
 for(const stage of ['create','click'] as const)await browserFixture(stage,async state=>{
  await assert.rejects(createDocumentRuntime().save(scope,file),/Download unavailable/);assert.equal(state.created,1);assert.equal(state.revoked,1);
 });
});
test('PDF retry after failed download creates a new request, never reports a completed save',async()=>{
 await browserFixture('click',async()=>{await assert.rejects(createDocumentRuntime().save(scope,file));});
 await browserFixture(null,async state=>{assert.equal(await createDocumentRuntime().save(scope,file),'download_requested');assert.equal(state.clicked,1);assert.equal(state.revoked,1);});
});
test('invalid PDF blocks download and JSON export frees URLs on both request success and error',async()=>{
 await browserFixture(null,async state=>{await assert.rejects(createDocumentRuntime().save(scope,{...file,bytes:new Uint8Array(8)}),{code:'INVALID_FILE'});assert.equal(state.created,0);assert.equal(state.clicked,0);
  assert.equal(await createExportRuntime().save(snapshot),'download_requested');assert.equal(state.revoked,1);
 });
 await browserFixture('click',async state=>{await assert.rejects(createExportRuntime().save(snapshot));assert.equal(state.revoked,1);});
});
