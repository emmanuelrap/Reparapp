import test from 'node:test';import assert from 'node:assert/strict';
import {decodeMediaEntry,mediaReservation,type PreparedMedia} from '../domain/job-media';
import {decodeMediaDraft} from './media-drafts';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'},id='00000000-0000-4000-8000-000000000004';
const file:PreparedMedia={uri:'local',kind:'video',bytes:100,width:1920,height:1080,durationMs:30000,mime:'video/mp4',quality:'1080',sha256:'a'.repeat(64)};
test('media captions use the database Unicode character limit for reservation, draft and read',()=>{
 const caption='🔧'.repeat(500),reservation=mediaReservation(scope,id,file,'reception',caption);
 assert.equal(decodeMediaEntry({...reservation,created_at:'2026-10-06T12:00:00Z',state:'ready'},scope).caption,caption);
 assert.equal(decodeMediaDraft({schema_version:1,id,category:'reception',caption,quality:'1080',source:file,prepared:file,pending:reservation},scope).caption,caption);
 assert.throws(()=>mediaReservation(scope,id,file,'reception','🔧'.repeat(501)));
});
