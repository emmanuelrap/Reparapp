import { SerialQueue, type KeyValueStorage } from './storage';
import { MediaError, mediaReservation, sameReservation, validateMediaScope, validatePrepared, validateSource, type LocalMedia, type MediaCategory, type MediaQuality, type MediaReservation, type MediaScope, type PreparedMedia } from '../domain/job-media';
import { itemUuid } from '../domain/job-items';

export type MediaDraft = { schema_version: 1; id: string; category: MediaCategory; caption: string; quality: MediaQuality; source: LocalMedia; prepared: PreparedMedia | null; pending: MediaReservation | null };
export function mediaLocalKey(s: MediaScope) { validateMediaScope(s); return `media-v1:${s.actorId}:${s.businessId}:${s.jobId}`; }
export function decodeMediaDraft(d: MediaDraft, s: MediaScope) {
  if (!d || d.schema_version !== 1 || !itemUuid(d.id) || !Object.hasOwn(d,'prepared') || !Object.hasOwn(d,'pending') || typeof d.caption !== 'string' || Array.from(d.caption).length > 500 || !['vehicle','reception','progress'].includes(d.category) || !['1080','720'].includes(d.quality)) throw new MediaError('STORAGE');
  validateSource(d.source);
  if (d.prepared !== null) {
    validatePrepared(d.prepared);
    if (d.prepared.kind !== d.source.kind || d.prepared.quality !== d.quality) throw new MediaError('STORAGE');
  }
  if (d.category === 'vehicle' && d.source.kind !== 'photo') throw new MediaError('STORAGE');
  if (d.pending !== null) {
    if (!d.prepared) throw new MediaError('STORAGE');
    const r = mediaReservation(s, d.id, d.prepared, d.category, d.caption);
    if (!sameReservation({ ...d.pending, created_at: '', state: 'pending' }, r)) throw new MediaError('STORAGE');
  }
  return d;
}
type MediaStorage = KeyValueStorage & { atomicUpdate?: (key:string, update:(raw:string|null)=>{value:string|null;result:boolean})=>Promise<boolean> };
// The queue coordinates one runtime; atomicUpdate also protects supported storage across contexts.
const mediaDraftQueue = new SerialQueue();
export class MediaDraftStore {
  private queue = mediaDraftQueue;
  constructor(private storage: MediaStorage) {}
  private async update(key:string,change:(raw:string|null)=>{value:string|null;result:boolean}) {
    if(this.storage.atomicUpdate)return this.storage.atomicUpdate(key,change);
    const old=await this.storage.getItem(key),next=change(old);
    if(next.result&&next.value!==old){if(next.value===null)await this.storage.removeItem(key);else await this.storage.setItem(key,next.value);}
    return next.result;
  }
  read(s: MediaScope): Promise<MediaDraft | null> {
    return this.queue.run(async () => { try { const raw = await this.storage.getItem(mediaLocalKey(s)); return raw===null ? null : decodeMediaDraft(JSON.parse(raw), s); } catch { throw new MediaError('STORAGE'); } });
  }
  // Native filesystem deletion is synchronous; this queue excludes other stores in this runtime only.
  runNativeCleanup(s:MediaScope,id:string,remove:()=>void){return this.queue.run(async()=>{try{
    if(!itemUuid(id))throw new MediaError('STORAGE');const raw=await this.storage.getItem(mediaLocalKey(s));
    if(raw!==null&&decodeMediaDraft(JSON.parse(raw),s).id===id)throw new MediaError('STORAGE');
    remove();
  }catch{throw new MediaError('STORAGE');}});}
  async write(s: MediaScope, draft: MediaDraft) {
    const snapshot=decodeMediaDraft(JSON.parse(JSON.stringify(draft)),s),raw=JSON.stringify(snapshot);
    return this.queue.run(async () => { try { await this.update(mediaLocalKey(s),oldRaw=>{if(oldRaw!==null){const old=decodeMediaDraft(JSON.parse(oldRaw),s);if((old.pending&&JSON.stringify(old)!==raw)||old.id!==snapshot.id)throw new MediaError('CONFLICT');}return {value:raw,result:true};}); } catch(e) { if(e instanceof MediaError&&e.code==='CONFLICT')throw e;throw new MediaError('STORAGE'); } });
  }
  // Compare and replace within this runtime; separate processes are not locked.
  writeIfUnchanged(s:MediaScope,expected:MediaDraft|null,next:MediaDraft){let raw:string,base:string;try{raw=JSON.stringify(decodeMediaDraft(JSON.parse(JSON.stringify(next)),s));base=JSON.stringify(expected===null?null:decodeMediaDraft(JSON.parse(JSON.stringify(expected)),s));}catch{return Promise.reject(new MediaError('STORAGE'));}return this.queue.run(async()=>{try{return await this.update(mediaLocalKey(s),oldRaw=>{const old=oldRaw===null?null:decodeMediaDraft(JSON.parse(oldRaw),s);if(JSON.stringify(old)===raw)return {value:oldRaw,result:true};if(JSON.stringify(old)!==base||old?.pending)return {value:oldRaw,result:false};return {value:raw,result:true};});}catch{throw new MediaError('STORAGE');}});}
  clear(s: MediaScope, expected: MediaDraft) {
    const snapshot=JSON.stringify(expected);return this.queue.run(async () => { try { return await this.update(mediaLocalKey(s),raw=>{if(raw===null||JSON.stringify(decodeMediaDraft(JSON.parse(raw),s))!==snapshot)return {value:raw,result:false};return {value:null,result:true};}); } catch { throw new MediaError('STORAGE'); } });
  }
}

export class MediaDraftConflict extends MediaError { constructor(){super('CONFLICT');} }

// Each mounted editor compares against its own last confirmed local snapshot.
export class MediaDraftSession {
 private queue=new SerialQueue();private base:MediaDraft|null=null;private uncertain:MediaDraft|undefined;private ready=false;private identity='';
 constructor(private store:MediaDraftStore){}
 private key(s:MediaScope){return JSON.stringify([s.actorId,s.businessId,s.jobId]);}
 private check(s:MediaScope){if(!this.ready||this.identity!==this.key(s))throw new MediaError('STORAGE');}
 initialize(s:MediaScope){return this.queue.run(async()=>{this.ready=false;const d=await this.store.read(s);this.base=d;this.uncertain=undefined;this.identity=this.key(s);this.ready=true;return d;});}
 write(s:MediaScope,d:MediaDraft){const snapshot=JSON.parse(JSON.stringify(d)) as MediaDraft;return this.queue.run(async()=>{this.check(s);if(this.uncertain){const actual=await this.store.read(s);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}let ok:boolean;try{ok=await this.store.writeIfUnchanged(s,this.base,snapshot);}catch(e){this.uncertain=snapshot;throw e;}if(!ok)throw new MediaDraftConflict();this.base=snapshot;});}
 clear(s:MediaScope,expected:MediaDraft){const snapshot=JSON.parse(JSON.stringify(expected)) as MediaDraft;return this.queue.run(async()=>{this.check(s);const ok=await this.store.clear(s,snapshot);if(ok)this.base=null;return ok;});}
}
