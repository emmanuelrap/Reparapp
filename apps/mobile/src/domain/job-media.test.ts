import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaReservation, validatePrepared, validateSource, videoSettings, decodeMediaEntry, type PreparedMedia } from './job-media';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'},id='00000000-0000-4000-8000-000000000004';
const file:PreparedMedia={uri:'local',kind:'video',bytes:100,width:1920,height:1080,durationMs:30000,mime:'video/mp4',quality:'1080',sha256:'a'.repeat(64)};
test('1080p uses long-edge 1920, keeps portrait/aspect/audio, 720 and lower sources never upscale',()=>{
 assert.equal(videoSettings(3840,2160,'1080').maxSize,1920);assert.equal(videoSettings(2160,3840,'1080').maxSize,1920);
 assert.equal(videoSettings(3840,2160,'720').maxSize,1280);assert.equal(videoSettings(640,480,'1080').maxSize,640);
 assert.equal(videoSettings(2000,2000,'1080').maxSize,1080);assert.equal(videoSettings(3840,2160,'1080').stripAudio,false);
 assert.equal(videoSettings(3840,2160,'1080').minimumFileSizeForCompress,0);assert.throws(()=>videoSettings(0,1080,'1080'));
});
test('media bounds distinguish input, prepared output and mandatory duration; unknown is not zero',()=>{
 validateSource({...file,width:3840,height:2160,bytes:50*1024*1024});validatePrepared(file);
 for(const patch of [{durationMs:null},{durationMs:30001},{bytes:0},{width:0},{bytes:21*1024*1024},{mime:'image/jpeg'},{width:3840},{sha256:'bad'}])assert.throws(()=>validatePrepared({...file,...patch} as PreparedMedia));
 assert.throws(()=>validatePrepared({...file,kind:'photo',mime:'image/jpeg',durationMs:null}));
});
test('reservation freezes scope and payload; vehicle identification is photo-only; malformed remote rows reject',()=>{
 const r=mediaReservation(scope,id,file,'reception','  Noise  ');assert.equal(r.caption,'Noise');assert.equal(r.object_path,`${scope.businessId}/${scope.jobId}/${id}.mp4`);
 const e={...r,created_at:'2026-10-06T12:00:00Z',state:'ready'};assert.equal(decodeMediaEntry(e,scope).id,id);
 for(const patch of [{business_id:scope.actorId},{object_path:'other.mp4'},{duration_ms:null},{created_by:'bad'},{state:'invalid'},{caption:5}])assert.throws(()=>decodeMediaEntry({...e,...patch},scope));
 assert.throws(()=>mediaReservation(scope,id,file,'vehicle',''));assert.throws(()=>mediaReservation(scope,id,file,'progress','a'.repeat(501)));
});
