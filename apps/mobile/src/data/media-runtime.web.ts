import * as ImagePicker from 'expo-image-picker';
import { MediaError, mediaLimits, validatePrepared, validateSource, type LocalMedia, type MediaScope } from '../domain/job-media';
import { itemUuid } from '../domain/job-items';
import { MediaDraftStore, decodeMediaDraft, mediaLocalKey } from './media-drafts';
import type { MediaRuntime } from './media-runtime-types';

const database = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('workshop-media-local-v1', 1);
  request.onupgradeneeded = () => { request.result.createObjectStore('files'); };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new MediaError('STORAGE'));
  request.onblocked = () => reject(new MediaError('STORAGE'));
});
async function local<T>(key: string, mode: 'read' | 'write' | 'delete', value?: string | Blob): Promise<T | undefined> {
  const db = await database();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction('files', mode === 'read' ? 'readonly' : 'readwrite'), store = transaction.objectStore('files');
      const request = mode === 'read' ? store.get(key) : mode === 'write' ? store.put(value, key) : store.delete(key);
      let result: T | undefined;
      request.onsuccess = () => { result = request.result as T | undefined; };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = transaction.onabort = () => reject(new MediaError('STORAGE'));
    });
  } finally { db.close(); }
}
async function deleteFiles(s:MediaScope,id:string,keys:string[]):Promise<void>{
  const db=await database();
  try{return await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),request=store.get(mediaLocalKey(s));
    let failure:unknown;
    tx.oncomplete=()=>resolve();
    tx.onabort=tx.onerror=()=>reject(failure??new MediaError('STORAGE'));
    request.onsuccess=()=>{try{
      const raw=request.result;
      if(raw!==undefined){if(typeof raw!=='string'||decodeMediaDraft(JSON.parse(raw),s).id===id)throw new MediaError('STORAGE');}
      for(const key of keys)store.delete(key);
    }catch(e){failure=e instanceof MediaError?e:new MediaError('STORAGE');try{tx.abort();}catch{/* Already inactive. */}reject(failure);}};
  });}finally{db.close();}
}
// IndexedDB read/write transaction serializes the comparison across tabs.
async function atomicUpdate(key:string, update:(raw:string|null)=>{value:string|null;result:boolean}):Promise<boolean> {
  const db=await database();
  try { return await new Promise<boolean>((resolve,reject)=>{
    const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),request=store.get(key);
    let result=false, failure:unknown;
    request.onsuccess=()=>{try{const raw=request.result;if(raw!==undefined&&typeof raw!=='string')throw new MediaError('STORAGE');const next=update(raw??null);result=next.result;if(result&&next.value!==raw){if(next.value===null)store.delete(key);else store.put(next.value,key);}}catch(e){failure=e;tx.abort();}};
    tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(failure??new MediaError('STORAGE'));
  }); } finally { db.close(); }
}
function fileKey(s: MediaScope, id: string, suffix: string) { if (!itemUuid(id)) throw new MediaError('STORAGE'); return `${mediaLocalKey(s)}:${id}:${suffix}`; }
type PreviewLease={release():Promise<void>};
async function previewLease(s:MediaScope,id:string,mode:'shared'|'exclusive',signal?:AbortSignal):Promise<PreviewLease>{
  const name=`media-preview:${fileKey(s,id,'lease')}`,locks=globalThis.navigator?.locks;
  if(!locks)throw new MediaError('STORAGE');
  let accept!:(lease:PreviewLease|null)=>void,fail!:(error:unknown)=>void;
  const acquired=new Promise<PreviewLease|null>((resolve,reject)=>{accept=resolve;fail=reject;});
  let completed!:Promise<unknown>;
  try{completed=locks.request(name,{mode,ifAvailable:mode==='exclusive',...(signal?{signal}:{})},async lock=>{
    if(!lock){accept(null);return;}
    let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
    accept({release(){release();return completed.then(()=>undefined,()=>undefined);}});await held;
  });void completed.catch(fail);}catch(e){fail(e);}
  const lease=await acquired;if(!lease)throw new MediaError('STORAGE');return lease;
}
async function blob(s: MediaScope, id: string, uri: string) {
  const prefix = fileKey(s,id,'prepared-');
  if (![fileKey(s,id,'source'), fileKey(s,id,'prepared')].includes(uri) && !(uri.startsWith(prefix) && /^[a-f0-9]{64}$/.test(uri.slice(prefix.length)))) throw new MediaError('STORAGE');
  const value = await local<Blob>(uri, 'read');
  if (value === undefined) throw new MediaError('MISSING');
  if (!(value instanceof Blob)) throw new MediaError('INTEGRITY');
  return value;
}
function dimensions(file: Blob, kind: 'photo' | 'video'): Promise<{ width: number; height: number; durationMs: number | null }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), element = document.createElement(kind === 'photo' ? 'img' : 'video');
    let finished = false;
    const finish = (error?: boolean) => {
      if (finished) return; finished = true; clearTimeout(timer);
      const value = element instanceof HTMLVideoElement ? { width: element.videoWidth, height: element.videoHeight, durationMs: Math.round(element.duration * 1000) } : { width: element.naturalWidth, height: element.naturalHeight, durationMs: null };
      element.removeAttribute('src'); if (element instanceof HTMLVideoElement) element.load(); URL.revokeObjectURL(url);
      if (error) reject(new MediaError('VALIDATION')); else resolve(value);
    };
    const timer = setTimeout(() => finish(true), 10000);
    element.onerror = () => finish(true);
    if (element instanceof HTMLVideoElement) { element.preload = 'metadata'; element.onloadedmetadata = () => finish(); } else element.onload = () => finish();
    element.src = url;
  });
}
async function photo(file: Blob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image(), url = URL.createObjectURL(file);
    const timer = setTimeout(() => { URL.revokeObjectURL(url); reject(new MediaError('PREPARE')); }, 10000);
    image.onerror = () => { clearTimeout(timer); URL.revokeObjectURL(url); reject(new MediaError('PREPARE')); };
    image.onload = () => {
      const scale = Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)), canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(image.naturalWidth*scale)); canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
      const context = canvas.getContext('2d');
      if (!context) { clearTimeout(timer); URL.revokeObjectURL(url); reject(new MediaError('PREPARE')); return; }
      context.drawImage(image,0,0,canvas.width,canvas.height);
      canvas.toBlob(result => { clearTimeout(timer); URL.revokeObjectURL(url); if (result) resolve(result); else reject(new MediaError('PREPARE')); },'image/jpeg',0.8);
    }; image.src=url;
  });
}
async function hash(bytes: ArrayBuffer) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join(''); }
export function createMediaRuntime(): MediaRuntime {
  return {
    drafts: new MediaDraftStore({ async getItem(key) { return await local<string>(key,'read') ?? null; }, async setItem(key,value) { await local(key,'write',value); }, async removeItem(key) { await local(key,'delete'); }, atomicUpdate }),
    async hold(s,id,signal) { fileKey(s,id,'lease');if(signal.aborted)throw new MediaError('PREPARE');return globalThis.navigator?.locks?await previewLease(s,id,'shared',signal):{async release(){}}; },
    async pick(s,id,kind,camera) {
      // Call the picker before any await, preserving the browser's user activation.
      const result = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: kind==='photo'?['images']:['videos'], allowsEditing:false, videoMaxDuration:30, quality:1 });
      if (result.canceled) return null;
      const asset = result.assets[0], file = asset.file;
      if (!file || file.size > mediaLimits.sourceBytes || kind === 'video' && file.type !== 'video/mp4') throw new MediaError('VALIDATION');
      const metadata = await dimensions(file,kind), uri=fileKey(s,id,'source');
      const source: LocalMedia = { uri,kind,bytes:file.size,...metadata }; validateSource(source);
      await local(uri,'write',file); return source;
    },
    async prepare(s,id,source,quality,signal,progress) {
      validateSource(source);if(signal.aborted)throw new MediaError('PREPARE');
      let lease:PreviewLease|null=null;
      try{lease=globalThis.navigator?.locks?await previewLease(s,id,'shared',signal):null;}catch(e){if(signal.aborted)throw new MediaError('PREPARE');throw e;}
      try{
        if(signal.aborted)throw new MediaError('PREPARE');
        const original = await blob(s,id,source.uri);
        if(signal.aborted) throw new MediaError('PREPARE');
        // No browser video transcoder: validate the original, never label passthrough as compressed.
        const file = source.kind === 'photo' ? await photo(original) : original;
        if (file.size > (source.kind === 'photo' ? mediaLimits.photoBytes : mediaLimits.videoBytes)) throw new MediaError('LIMIT');
        const metadata = await dimensions(file,source.kind), bytes = await file.arrayBuffer();
        const sha256 = await hash(bytes);
        const prepared = { ...source, ...metadata, uri:fileKey(s,id,`prepared-${sha256}`), bytes:file.size, mime:source.kind==='photo'?'image/jpeg' as const:'video/mp4' as const, quality, sha256 };
        validatePrepared(prepared);
        if(signal.aborted) throw new MediaError('PREPARE');
        await local(prepared.uri,'write',file); progress(1); return prepared;
      }finally{await lease?.release();}
    },
    async body(s,id,file) {
      validatePrepared(file);const lease=globalThis.navigator?.locks?await previewLease(s,id,'shared'):null;
      try{const data=await blob(s,id,file.uri);if(data.size!==file.bytes) throw new MediaError('INTEGRITY');const bytes=await data.arrayBuffer();if(await hash(bytes)!==file.sha256)throw new MediaError('INTEGRITY');return bytes;}
      finally{await lease?.release();}
    },
    async preview(s,id,file) {
      // Older or insecure browsers can still preview; cleanup remains disabled
      // there because it cannot exclude a different context using these bytes.
      const lease=globalThis.navigator?.locks?await previewLease(s,id,'shared'):null;
      try{const uri=URL.createObjectURL(await blob(s,id,file.uri));return {uri,release(){URL.revokeObjectURL(uri);return lease?.release();}};}
      catch(e){await lease?.release();throw e;}
    },
    async cleanup(s,draft) {
      const source=fileKey(s,draft.id,'source');
      if(draft.source.uri!==source)throw new MediaError('STORAGE');
      const prepared=draft.prepared?.uri;
      if(prepared){const prefix=fileKey(s,draft.id,'prepared-'),hash=draft.prepared!.sha256;if(prepared!==fileKey(s,draft.id,'prepared')&&(!/^[a-f0-9]{64}$/.test(hash)||prepared!==prefix+hash))throw new MediaError('STORAGE');}
      const lease=await previewLease(s,draft.id,'exclusive');
      try{await deleteFiles(s,draft.id,prepared?[prepared,source]:[source]);}finally{await lease.release();}
    },
  };
}
