import { itemUuid } from './job-items';

export const MEDIA_BUCKET = 'workshop-media';
export const mediaLimits = { videoBytes: 20 * 1024 * 1024, photoBytes: 5 * 1024 * 1024, sourceBytes: 100 * 1024 * 1024, durationMs: 30000, entries: 20,
  // Espacio total por negocio; lo hace valer el servidor (sql/37_tope_espacio_negocio.sql).
  businessBytes: 2 * 1024 * 1024 * 1024 } as const;
export type MediaQuality = '1080' | '720';
export type MediaKind = 'photo' | 'video';
export type MediaCategory = 'vehicle' | 'reception' | 'progress';
export const mediaCategories: Record<MediaCategory, string> = { vehicle: 'Identificación de lo recibido', reception: 'Recepción', progress: 'Avance del trabajo' };
export type MediaScope = { actorId: string; businessId: string; jobId: string };
export type LocalMedia = { uri: string; kind: MediaKind; bytes: number; width: number; height: number; durationMs: number | null };
export type PreparedMedia = LocalMedia & { mime: 'image/jpeg' | 'video/mp4'; quality: MediaQuality; sha256: string };
export type MediaEntry = { id: string; business_id: string; job_id: string; created_by: string; created_at: string; kind: MediaKind; category: MediaCategory; caption: string | null; object_path: string; mime: PreparedMedia['mime']; size_bytes: number; width: number; height: number; duration_ms: number | null; content_hash: string; state: 'pending' | 'ready' };
export type MediaReservation = Omit<MediaEntry, 'created_at' | 'state'>;
export class MediaError extends Error { constructor(public code: 'VALIDATION' | 'PERMISSION' | 'UNSUPPORTED' | 'PREPARE' | 'STORAGE' | 'REMOTE' | 'SETUP' | 'CONFLICT' | 'INTEGRITY' | 'MISSING' | 'ACCESS' | 'LIMIT' | 'FULL' | 'QUOTA') { super(code); } }
export function validateMediaScope(s: MediaScope) { if (![s.actorId, s.businessId, s.jobId].every(itemUuid)) throw new MediaError('VALIDATION'); }
export function videoSettings(width: number, height: number, quality: MediaQuality) {
  if (![width, height].every(v => Number.isFinite(v) && v > 0) || !['1080', '720'].includes(quality)) throw new MediaError('VALIDATION');
  const short = Number(quality), long = short === 1080 ? 1920 : 1280;
  const scale = Math.min(1, short / Math.min(width, height), long / Math.max(width, height));
  // Compressor's maxSize is the LONG edge, not the usual 1080p short edge.
  return { maxSize: Math.max(2, Math.floor(Math.max(width, height) * scale / 2) * 2), bitrate: quality === '1080' ? 2500000 : 1500000, compressionMethod: 'manual' as const, minimumFileSizeForCompress: 0, stripAudio: false };
}
export function validateSource(m: LocalMedia) {
  if (!['photo', 'video'].includes(m.kind) || !m.uri || !Number.isSafeInteger(m.bytes) || m.bytes < 1 || m.bytes > mediaLimits.sourceBytes || ![m.width, m.height].every(v => Number.isSafeInteger(v) && v > 0 && v <= 20000)) throw new MediaError('VALIDATION');
  if (m.kind === 'video' && (m.durationMs === null || !Number.isFinite(m.durationMs) || m.durationMs <= 0 || m.durationMs > mediaLimits.durationMs)) throw new MediaError('LIMIT');
}
export function validatePrepared(m: PreparedMedia) {
  validateSource(m);
  if (!['1080', '720'].includes(m.quality) || !/^[a-f0-9]{64}$/.test(m.sha256) || m.mime !== (m.kind === 'photo' ? 'image/jpeg' : 'video/mp4')) throw new MediaError('VALIDATION');
  if (m.bytes > (m.kind === 'photo' ? mediaLimits.photoBytes : mediaLimits.videoBytes)) throw new MediaError('LIMIT');
  const short = m.kind === 'photo' ? 1600 : Number(m.quality), long = m.kind === 'photo' ? 1600 : m.quality === '1080' ? 1920 : 1280;
  if (Math.min(m.width, m.height) > short || Math.max(m.width, m.height) > long || m.kind === 'photo' && m.durationMs !== null) throw new MediaError('LIMIT');
}
export function mediaReservation(s: MediaScope, id: string, m: PreparedMedia, category: MediaCategory, caption: string): MediaReservation {
  validateMediaScope(s); validatePrepared(m);
  if (!itemUuid(id) || !Object.hasOwn(mediaCategories, category) || Array.from(caption.trim()).length > 500 || category === 'vehicle' && m.kind !== 'photo') throw new MediaError('VALIDATION');
  return { id, business_id: s.businessId, job_id: s.jobId, created_by: s.actorId, kind: m.kind, category, caption: caption.trim() || null, object_path: `${s.businessId}/${s.jobId}/${id}.${m.kind === 'photo' ? 'jpg' : 'mp4'}`, mime: m.mime, size_bytes: m.bytes, width: m.width, height: m.height, duration_ms: m.durationMs === null ? null : Math.round(m.durationMs), content_hash: m.sha256 };
}
export function decodeMediaEntry(raw: unknown, s: MediaScope): MediaEntry {
  if (!raw || typeof raw !== 'object') throw new MediaError('REMOTE');
  const e = raw as MediaEntry;
  const expected = mediaReservation({ ...s, actorId: e.created_by }, e.id, { uri: 'checked', kind: e.kind, bytes: e.size_bytes, width: e.width, height: e.height, durationMs: e.duration_ms, mime: e.mime, quality: '1080', sha256: e.content_hash }, e.category, e.caption ?? '');
  if (e.business_id !== s.businessId || e.job_id !== s.jobId || e.object_path !== expected.object_path || !['pending', 'ready'].includes(e.state) || typeof e.created_at !== 'string' || !Number.isFinite(Date.parse(e.created_at)) || e.caption !== expected.caption) throw new MediaError('REMOTE');
  return e;
}
export function sameReservation(e: MediaEntry, r: MediaReservation) { return Object.keys(r).every(k => e[k as keyof MediaEntry] === r[k as keyof MediaReservation]); }
export function mediaMessage(error: unknown) {
  const code = error instanceof MediaError ? error.code : 'REMOTE';
  return ({ VALIDATION: 'Archivo o datos no válidos. Elige una foto o un video compatible.', PERMISSION: 'Permite el acceso a la cámara y, para videos, al micrófono en los ajustes del dispositivo.', UNSUPPORTED: 'Este entorno no dispone del compresor de video. Usa una compilación de desarrollo de la app.', PREPARE: 'No se pudo preparar el archivo. Conservamos el original local para reintentar.', STORAGE: 'No se pudo guardar o recuperar el archivo en este dispositivo. No borres sus datos.', REMOTE: 'No se confirmó la carga. Reintenta el mismo adjunto; no se creará otro registro.', SETUP: 'Fotos y videos aún no están habilitados. Si tienes un borrador, consérvalo y contacta a soporte.', CONFLICT: 'El adjunto reservado tiene otros datos. Conserva el borrador y revisa el registro antes de continuar.', INTEGRITY: 'El archivo local no coincide con el borrador preparado. Conserva el borrador y contacta a soporte antes de continuar.', MISSING: 'El archivo local ya no está disponible. Conserva el borrador y contacta a soporte antes de continuar.', ACCESS: 'No se pudo comprobar tu sesión o acceso al negocio. Revisa tu cuenta y acceso antes de reintentar.', LIMIT: 'Usa videos de hasta 30 segundos y 20 MB, o fotos de hasta 5 MB. En web, el video debe estar ya reducido a 1080p o menos.', FULL: 'Este trabajo ya tiene 20 fotos y videos, el máximo por trabajo.', QUOTA: 'Tu negocio llegó al espacio máximo para fotos y videos (2 GB). Las que ya subiste se conservan.' })[code];
}
