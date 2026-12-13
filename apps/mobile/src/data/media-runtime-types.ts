import type { LocalMedia, MediaKind, MediaQuality, MediaScope, PreparedMedia } from '../domain/job-media';
import type { MediaDraft, MediaDraftStore } from './media-drafts';

export interface MediaRuntime {
  drafts: MediaDraftStore;
  hold(s: MediaScope, id: string, signal: AbortSignal): Promise<{release():void | Promise<void>}>;
  pick(s: MediaScope, id: string, kind: MediaKind, camera: boolean): Promise<LocalMedia | null>;
  prepare(s: MediaScope, id: string, source: LocalMedia, quality: MediaQuality, signal: AbortSignal, onProgress: (value: number) => void): Promise<PreparedMedia>;
  body(s: MediaScope, id: string, file: PreparedMedia): Promise<ArrayBuffer>;
  preview(s: MediaScope, id: string, file: LocalMedia): Promise<{ uri: string; release(): void | Promise<void> }>;
  cleanup(s: MediaScope, draft: MediaDraft): Promise<void>;
}
