import type { SupabaseClient } from '@supabase/supabase-js';
import { MEDIA_BUCKET, MediaError } from '../domain/job-media';
import type { MediaPort } from './job-media';
import {CryptoDigestAlgorithm,digest} from 'expo-crypto';
import {withRequestDeadline} from './request-deadline';
import {WorkshopReadError} from './workshop-read';

function failure(error: { code?: string; message?: string; statusCode?: string } | null) {
  if (!error) return;
  if (['42P01', 'PGRST205'].includes(error.code ?? '') || /Bucket not found/i.test(error.message ?? '')) throw new MediaError('SETUP');
  if (error.code === '42501' || error.statusCode === '403') throw new MediaError('ACCESS');
  if (error.message === 'MEDIA_LIMIT') throw new MediaError('FULL');
  if (error.message === 'MEDIA_STORAGE_LIMIT') throw new MediaError('QUOTA');
  throw new MediaError('REMOTE');
}
async function bounded<T>(fn: (signal: AbortSignal) => PromiseLike<T>, signal?:AbortSignal): Promise<T> {
  try { return await withRequestDeadline(fn,signal,60000); }
  catch(error) { throw error instanceof WorkshopReadError ? new MediaError('REMOTE') : error; }
}
export function createMediaPort(client: SupabaseClient): MediaPort {
  const scoped = (businessId: string, jobId: string) => client.from('job_media').select('*').eq('business_id', businessId).eq('job_id', jobId);
  return {
    async actor() { const { data, error } = await bounded(() => client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async access(s) {
      const [profile, job] = await Promise.all([
        bounded(signal => client.from('profiles').select('id').eq('id', s.actorId).abortSignal(signal).maybeSingle()),
        bounded(signal => client.from('jobs').select('id').eq('business_id', s.businessId).eq('id', s.jobId).abortSignal(signal).maybeSingle()),
      ]);
      failure(profile.error); failure(job.error);
      return profile.data?.id === s.actorId && job.data?.id === s.jobId;
    },
    async list(s, signal) { const { data, error } = await bounded(abortSignal => scoped(s.businessId, s.jobId).order('created_at').order('id').limit(21).abortSignal(abortSignal),signal); failure(error); return data ?? []; },
    async find(s, id) { const { data, error } = await bounded(signal => scoped(s.businessId, s.jobId).eq('id', id).abortSignal(signal).maybeSingle()); failure(error); return data; },
    async reserve(r) { const { error } = await bounded(signal => client.from('job_media').insert(r).abortSignal(signal)); failure(error); },
    async upload(r, bytes) {
      // ArrayBuffer, not RN FormData/Blob. No upsert: the stable object path cannot be overwritten.
      const { error } = await bounded(() => client.storage.from(MEDIA_BUCKET).upload(r.object_path, bytes, { contentType: r.mime, upsert: false, cacheControl: '60' })); failure(error);
    },
    async complete(s, id) { const { data, error } = await bounded(signal => client.from('job_media').update({ state: 'ready' }).eq('business_id', s.businessId).eq('job_id', s.jobId).eq('id', id).select('*').abortSignal(signal).single()); failure(error); return data; },
    async signedUrl(path) { const { data, error } = await bounded(() => client.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60)); failure(error); if (!data) throw new MediaError('REMOTE'); return data.signedUrl; },
    async download(path){
      const {data,error}=await bounded(()=>client.storage.from(MEDIA_BUCKET).download(path));failure(error);if(!data)throw new MediaError('REMOTE');
      if(data.size<1||data.size>20*1024*1024)throw new MediaError('LIMIT');
      const bytes=await data.arrayBuffer();const sha256=Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256,bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      return{bytes,mime:data.type,sha256};
    },
  };
}
