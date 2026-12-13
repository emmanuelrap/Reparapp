import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Directory, File, Paths } from 'expo-file-system';
import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { PermissionsAndroid, Platform } from 'react-native';
import { MediaError, mediaLimits, validatePrepared, validateSource, videoSettings, type LocalMedia, type MediaScope } from '../domain/job-media';
import { itemUuid } from '../domain/job-items';
import { MediaDraftStore, mediaLocalKey } from './media-drafts';
import { createReceptionStorage } from './reception-storage';
import type { MediaRuntime } from './media-runtime-types';
import { acquireNativeMediaLease, requireNativeMediaIdle } from './native-media-leases';

function folder(s: MediaScope) { mediaLocalKey(s); return new Directory(Paths.document, 'workshop-media', s.actorId, s.businessId, s.jobId); }
function owned(s: MediaScope, id: string, uri: string) {
  const version = uri.match(/-prepared-([a-f0-9]{64})\.(jpg|mp4)$/);
  const suffixes = ['source.jpg','source.mp4','prepared.jpg','prepared.mp4', ...(version ? [`prepared-${version[1]}.${version[2]}`] : [])];
  if (!itemUuid(id) || !suffixes.some(suffix => uri === new File(folder(s), `${id}-${suffix}`).uri)) throw new MediaError('STORAGE');
  return new File(uri);
}
async function hash(bytes: ArrayBuffer) { return Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes)), b => b.toString(16).padStart(2, '0')).join(''); }
async function compressor() { try { return await import('react-native-compressor'); } catch { throw new MediaError('UNSUPPORTED'); } }
export function createMediaRuntime(): MediaRuntime {
  const drafts=new MediaDraftStore(createReceptionStorage());
  return {
    drafts,
    async hold(s,id,signal) { mediaLocalKey(s);if(!itemUuid(id)||signal.aborted)throw new MediaError('PREPARE');return {release:acquireNativeMediaLease(s,id)}; },
    async pick(s, id, kind, camera) {
      if (!itemUuid(id)) throw new MediaError('VALIDATION');
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new MediaError('PERMISSION');
        if (kind === 'video' && Platform.OS === 'android' && await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO) !== PermissionsAndroid.RESULTS.GRANTED) throw new MediaError('PERMISSION');
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: kind === 'photo' ? ['images'] : ['videos'], allowsEditing: false, videoMaxDuration: 30, quality: 1, exif: false };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return null;
      const asset = result.assets[0], input = new File(asset.uri);
      const source: LocalMedia = { uri: asset.uri, kind, width: asset.width, height: asset.height, bytes: input.size, durationMs: kind === 'video' ? asset.duration ?? null : null };
      validateSource(source);
      const dir = folder(s); dir.create({ intermediates: true, idempotent: true });
      const target = new File(dir, `${id}-source.${kind === 'photo' ? 'jpg' : 'mp4'}`);
      input.copy(target);
      return { ...source, uri: target.uri };
    },
    async prepare(s, id, source, quality, signal, progress) {
      validateSource(source); const original = owned(s, id, source.uri);
      if (signal.aborted) throw new MediaError('PREPARE');
      if (!original.exists) throw new MediaError('MISSING');
      const release=acquireNativeMediaLease(s,id);
      try {
      let uri: string, width: number, height: number, durationMs: number | null = null;
      if (source.kind === 'photo') {
        const context = ImageManipulator.manipulate(source.uri);
        if (Math.max(source.width, source.height) > 1600) context.resize(source.width >= source.height ? { width: 1600 } : { height: 1600 });
        const image = await context.renderAsync(), result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
        uri = result.uri; width = result.width; height = result.height;
      } else {
        const { Video, getVideoMetaData } = await compressor();
        const metadata = await getVideoMetaData(source.uri);
        validateSource({ ...source, width: metadata.width, height: metadata.height, durationMs: metadata.duration * 1000 });
        let cancellationId = '';
        const abort = () => { if (cancellationId) Video.cancelCompression(cancellationId); };
        signal.addEventListener('abort', abort);
        try {
          uri = await Video.compress(source.uri, { ...videoSettings(metadata.width, metadata.height, quality), getCancellationId: id => { cancellationId = id; if (signal.aborted) abort(); } }, progress);
        } finally { signal.removeEventListener('abort', abort); }
        const output = await getVideoMetaData(uri);
        width = output.width; height = output.height; durationMs = Math.round(output.duration * 1000);
      }
      if (signal.aborted) throw new MediaError('PREPARE');
      const temporary = new File(uri);
      if (temporary.size > (source.kind === 'photo' ? mediaLimits.photoBytes : mediaLimits.videoBytes)) throw new MediaError('LIMIT');
      const bytes = await temporary.arrayBuffer();
      const prepared = { ...source, uri, width, height, durationMs, bytes: bytes.byteLength, quality, mime: source.kind === 'photo' ? 'image/jpeg' as const : 'video/mp4' as const, sha256: await hash(bytes) };
      validatePrepared(prepared);
      if (signal.aborted) throw new MediaError('PREPARE');
      const target = new File(folder(s), `${id}-prepared-${prepared.sha256}.${source.kind === 'photo' ? 'jpg' : 'mp4'}`);
      if (!target.exists) temporary.copy(target);
      progress(1);
      return { ...prepared, uri: target.uri };
      } finally { release(); }
    },
    async body(s, id, file) {
      validatePrepared(file);
      const local = owned(s, id, file.uri);
      if (!local.exists) throw new MediaError('MISSING');
      if (local.size !== file.bytes) throw new MediaError('INTEGRITY');
      const release=acquireNativeMediaLease(s,id);
      try {
        const bytes = await local.arrayBuffer();
        if (await hash(bytes) !== file.sha256) throw new MediaError('INTEGRITY');
        return bytes;
      } finally { release(); }
    },
    async preview(s, id, file) { const local = owned(s, id, file.uri); if (!local.exists) throw new MediaError('MISSING'); const release=acquireNativeMediaLease(s,id);return { uri: local.uri, release }; },
    async cleanup(s, draft) {
      // Validate the complete set before deleting anything; a corrupt second
      // reference must not remove the valid first file.
      if(!['photo','video'].includes(draft.source.kind))throw new MediaError('STORAGE');
      const sourceExt=draft.source.kind==='photo'?'jpg':'mp4';
      if(!draft.source.uri.endsWith(`-source.${sourceExt}`))throw new MediaError('STORAGE');
      if(draft.prepared){
        if(draft.prepared.kind!==draft.source.kind)throw new MediaError('STORAGE');
        const ext=draft.prepared.kind==='photo'?'jpg':'mp4',version=draft.prepared.uri.match(/-prepared-([a-f0-9]{64})\.(jpg|mp4)$/);
        if(version?(version[1]!==draft.prepared.sha256||version[2]!==ext):!draft.prepared.uri.endsWith(`-prepared.${ext}`))throw new MediaError('STORAGE');
      }
      const files = [draft.source, draft.prepared].filter(file => file !== null).map(file => owned(s, draft.id, file.uri));
      await drafts.runNativeCleanup(s,draft.id,()=>{
        requireNativeMediaIdle(s,draft.id);
        for (const file of files) if (file.exists) file.delete();
      });
    },
  };
}
