import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkedMediaFile,checkedSummaryFile,summaryPages,validateShareFile} from './share-files';
import {mediaReservation,type PreparedMedia} from './job-media';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'},id='00000000-0000-4000-8000-000000000004';
test('final sharing rejects MP4 headers shorter than the preparation minimum',()=>{
 for(const length of [8,9,10,11]){
  const bytes=new Uint8Array(length);bytes.set([102,116,121,112],4);
  assert.throws(()=>validateShareFile({bytes,mime:'video/mp4',name:'avance.mp4'}),{code:'INVALID_FILE'});
 }
 const mp4=new Uint8Array(12);mp4.set([102,116,121,112],4);
 assert.doesNotThrow(()=>validateShareFile({bytes:mp4,mime:'video/mp4',name:'avance.mp4'}));
});
test('media preparation rejects JPEG bytes that final sharing would reject',()=>{
 const bytes=new Uint8Array([255,216,255]);const photo:PreparedMedia={uri:'local',kind:'photo',mime:'image/jpeg',bytes:3,width:100,height:100,durationMs:null,quality:'1080',sha256:'a'.repeat(64)};
 const entry={...mediaReservation(scope,id,photo,'progress',''),created_at:'2026-10-06T12:00:00Z',state:'ready' as const};
 assert.throws(()=>checkedMediaFile(entry,bytes.buffer,photo.mime,photo.sha256),{code:'INVALID_FILE'});
});
test('share verifies ready state, MIME, exact size/hash and JPEG/MP4 signature, never forwards object URLs',()=>{
 const data=new Uint8Array([255,216,255,224,0,0,0,0]);const photo:PreparedMedia={uri:'local',kind:'photo',mime:'image/jpeg',bytes:data.length,width:100,height:100,durationMs:null,quality:'1080',sha256:'a'.repeat(64)};
 const entry={...mediaReservation(scope,id,photo,'progress','Internal caption'),created_at:'2026-10-06T12:00:00Z',state:'ready' as const};
 const file=checkedMediaFile(entry,data.buffer,'image/jpeg',photo.sha256);assert.equal(file.name,'avance.jpg');assert.deepEqual(Object.keys(file),['bytes','mime','name']);
 for(const [e,bytes,mime,hash] of [[{...entry,state:'pending'},data.buffer,'image/jpeg',photo.sha256],[entry,new ArrayBuffer(8),'image/jpeg',photo.sha256],[entry,data.buffer,'text/html',photo.sha256],[entry,data.buffer,'image/jpeg','b'.repeat(64)]] as const)assert.throws(()=>checkedMediaFile(e,bytes,mime,hash));
});
test('summary pagination preserves Unicode code points and all non-space content without truncating a long work',()=>{
 const text=('Cliente 😀 y vehículo áé\n'+'x'.repeat(200)+'\n').repeat(50);const pages=summaryPages(text);assert.ok(pages.length>1);assert.ok(pages.every(p=>p.length<=32));assert.ok(pages.flat().every(l=>Array.from(l).length<=32));
 assert.equal(pages.flat().join('').replace(/\s/g,''),text.replace(/\s/g,''));assert.throws(()=>summaryPages(''));assert.throws(()=>summaryPages('text',2));
});
test('summary requires PNG bytes and bounded file size, rejects malformed image signatures',()=>{
 const png=new Uint8Array([137,80,78,71,13,10,26,10]);assert.equal(checkedSummaryFile(png).name,'resumen.png');assert.throws(()=>checkedSummaryFile(new Uint8Array(8)));assert.throws(()=>checkedSummaryFile(new Uint8Array(5*1024*1024+1)));
 assert.doesNotThrow(()=>validateShareFile(checkedSummaryFile(png)));assert.throws(()=>validateShareFile({...checkedSummaryFile(png),name:'../private' as 'resumen.png'}));
});
