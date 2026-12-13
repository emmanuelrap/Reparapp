import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JobMediaService,type MediaPort} from './job-media';
import {mediaReservation,type MediaEntry,type PreparedMedia} from '../domain/job-media';
import {MessageDrafts,attemptMessageShare,type MessageDraft,type MessageArtifact} from './customer-message';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'},id='00000000-0000-4000-8000-000000000004';
test('private download reauthorizes after transfer and rejects wrong metadata/hash or revoked access',async()=>{
 const bytes=new Uint8Array([255,216,255,224,0,0,0,0]).buffer;const photo:PreparedMedia={uri:'local',kind:'photo',mime:'image/jpeg',bytes:8,width:100,height:100,durationMs:null,quality:'1080',sha256:'a'.repeat(64)};
 const e:MediaEntry={...mediaReservation(scope,id,photo,'progress',''),state:'ready',created_at:'2026-10-06T12:00:00Z'};let current=e,granted=true,transfers=0,bad=false;
 const port:MediaPort={async actor(){return scope.actorId;},async access(){return granted;},async find(){return current;},async list(){return[e];},async reserve(){},async upload(){},async complete(){return e;},async signedUrl(){throw Error('Never sign');},async download(path){assert.equal(path,e.object_path);transfers++;return{bytes,mime:'image/jpeg',sha256:bad?'b'.repeat(64):photo.sha256};}};
 const service=new JobMediaService(port);assert.equal((await service.download(scope,e)).bytes,bytes);assert.equal(transfers,1);
 current={...e,state:'pending'};await assert.rejects(service.download(scope,e));assert.equal(transfers,1);current=e;bad=true;await assert.rejects(service.download(scope,e));bad=false;
 port.download=async()=>{granted=false;return{bytes,mime:'image/jpeg',sha256:photo.sha256};};await assert.rejects(service.download(scope,e),/ACCESS/);
});
test('file preparation stores selected media/page and exact page content but no URL; browser download is not delivery',async()=>{
 let stored:string|null=null;const drafts=new MessageDrafts({async getItem(){return stored;},async setItem(_k,v){stored=v;},async removeItem(){stored=null;}});
 const d:MessageDraft={phone:'3111234567',text:'Hola',template:'progress',includeSummary:false,fileSelection:{kind:'summary',page:1},lastAttempt:null};
 const artifact:MessageArtifact={name:'resumen.png',mime:'image/png',media_id:null,page:1,total_pages:2,content_text:'Página exacta'};
 const next=await attemptMessageShare(drafts,scope,d,'Hola','file',async()=>{assert.equal((await drafts.read(scope))?.lastAttempt?.file?.content_text,'Página exacta');return'downloaded';},undefined,artifact);
 assert.equal(next.lastAttempt?.outcome,'downloaded');assert.equal(next.lastAttempt?.phone,'');assert.equal((await drafts.read(scope))?.fileSelection?.kind,'summary');assert.doesNotMatch(stored??'',/https|object_path/);
 await assert.rejects(attemptMessageShare(drafts,scope,d,'Hola','file',async()=>'unconfirmed',undefined,{...artifact,page:3}),{code:'STORAGE_ERROR'});
});
