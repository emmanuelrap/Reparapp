import test from 'node:test';import assert from 'node:assert/strict';
import {MediaDraftStore,type MediaDraft} from './media-drafts';
const scope={actorId:'00000000-0000-4000-8000-000000000001',businessId:'00000000-0000-4000-8000-000000000002',jobId:'00000000-0000-4000-8000-000000000003'};
test('invalid media draft rejects asynchronously without replacing saved data',async()=>{
 let writes=0;const store=new MediaDraftStore({async getItem(){return 'existing'},async setItem(){writes++},async removeItem(){throw Error('no delete')}});
 let result:Promise<void>|undefined;assert.doesNotThrow(()=>{result=store.write(scope,{} as MediaDraft)});
 await assert.rejects(result!,{code:'STORAGE'});assert.equal(writes,0);
});
