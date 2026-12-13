import { MediaError, decodeMediaEntry, sameReservation, validateMediaScope, type MediaEntry, type MediaReservation, type MediaScope } from '../domain/job-media';

export interface MediaPort {
  actor(): Promise<string | null>;
  access(s: MediaScope): Promise<boolean>;
  list(s: MediaScope, signal: AbortSignal): Promise<unknown[]>;
  find(s: MediaScope, id: string): Promise<unknown | null>;
  reserve(r: MediaReservation): Promise<void>;
  upload(r: MediaReservation, bytes: ArrayBuffer): Promise<void>;
  complete(s: MediaScope, id: string): Promise<unknown>;
  signedUrl(path: string): Promise<string>;
  download?(path:string):Promise<{bytes:ArrayBuffer;mime:string;sha256:string}>;
}
export class JobMediaService {
  constructor(private port: MediaPort) {}
  private async authorize(s: MediaScope) { validateMediaScope(s); if (await this.port.actor() !== s.actorId || !await this.port.access(s) || await this.port.actor() !== s.actorId) throw new MediaError('ACCESS'); }
  async list(s: MediaScope, signal: AbortSignal) {
    if (signal.aborted) throw new MediaError('REMOTE');
    await this.authorize(s);
    if (signal.aborted) throw new MediaError('REMOTE');
    const rows = await this.port.list(s, signal);
    if (signal.aborted) throw new MediaError('REMOTE');
    if (!Array.isArray(rows) || rows.length > 20) throw new MediaError('REMOTE');
    const entries = rows.map(r => decodeMediaEntry(r, s));
    if (new Set(entries.map(e => e.id)).size !== entries.length) throw new MediaError('REMOTE');
    await this.authorize(s);
    if (signal.aborted) throw new MediaError('REMOTE');
    return entries;
  }
  async save(s: MediaScope, r: MediaReservation, bytes: ArrayBuffer): Promise<MediaEntry> {
    await this.authorize(s);
    if (r.business_id !== s.businessId || r.job_id !== s.jobId || r.created_by !== s.actorId || bytes.byteLength !== r.size_bytes) throw new MediaError('VALIDATION');
    decodeMediaEntry({ ...r, created_at: new Date().toISOString(), state: 'pending' }, s);
    let raw = await this.port.find(s, r.id);
    if (raw === null) {
      await this.authorize(s);
      try { await this.port.reserve(r); }
      catch (error) {
        // A lost reservation response or a concurrent same-ID request is recovered by reading its exact immutable payload.
        await this.authorize(s);
        raw = await this.port.find(s, r.id);
        if (raw === null) throw error;
      }
      if (raw === null) { await this.authorize(s); raw = await this.port.find(s, r.id); }
    }
    let entry = decodeMediaEntry(raw, s);
    if (!sameReservation(entry, r)) throw new MediaError('CONFLICT');
    if (entry.state === 'ready') { await this.authorize(s); return entry; }
    await this.authorize(s);
    try { await this.port.upload(r, bytes); }
    catch (error) {
      // Do not treat "already exists" or a timeout as success: only finalization checks the actual object metadata.
      await this.authorize(s);
      try { entry = decodeMediaEntry(await this.port.complete(s, r.id), s); }
      catch { throw error; }
      if (!sameReservation(entry, r) || entry.state !== 'ready') throw new MediaError('REMOTE');
      await this.authorize(s);
      return entry;
    }
    await this.authorize(s);
    entry = decodeMediaEntry(await this.port.complete(s, r.id), s);
    if (!sameReservation(entry, r) || entry.state !== 'ready') throw new MediaError('REMOTE');
    // A persisted effect is not confirmation for an identity that left while it was loading.
    await this.authorize(s);
    return entry;
  }
  async url(s: MediaScope, e: MediaEntry) {
    await this.authorize(s);
    const current = decodeMediaEntry(await this.port.find(s, e.id), s);
    if (current.state !== 'ready' || current.object_path !== e.object_path) throw new MediaError('ACCESS');
    await this.authorize(s);
    const url = await this.port.signedUrl(current.object_path);
    if (!/^https:\/\//.test(url)) throw new MediaError('REMOTE');
    await this.authorize(s);
    return url;
  }
  async download(s:MediaScope,e:MediaEntry){
    await this.authorize(s);
    const current=decodeMediaEntry(await this.port.find(s,e.id),s);
    if(current.state!=='ready'||!sameReservation(current,e))throw new MediaError('ACCESS');
    if(!this.port.download)throw new MediaError('UNSUPPORTED');
    await this.authorize(s);
    const data=await this.port.download(current.object_path);
    await this.authorize(s); // Revocation while bytes were loading must stop sharing.
    if(data.bytes.byteLength!==current.size_bytes||data.mime.split(';')[0]!==current.mime||data.sha256!==current.content_hash)throw new MediaError('REMOTE');
    return data;
  }
}
