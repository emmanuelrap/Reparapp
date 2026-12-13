import type { KeyValueStorage } from './storage';
// Immutable chunks plus a last-written pointer preserve the previous capture on a partial write.
// 400 Unicode code points fit historical 2 KiB limits, including emoji.
export class ChunkStorage implements KeyValueStorage {
  constructor(private storage: KeyValueStorage, private uuid: () => string, private maxChunks = 200) {
    if (!Number.isInteger(maxChunks) || maxChunks < 1 || maxChunks > 8192) throw new Error('Invalid capture limit');
  }
  private key(key: string) { return key.replace(/[^a-zA-Z0-9._-]/g, '_'); }
  private async manifest(key: string): Promise<{ generation: string; count: number } | null> {
    const raw = await this.storage.getItem(key);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.generation !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(value.generation) || !Number.isInteger(value.count) || value.count < 1 || value.count > this.maxChunks) throw new Error('Invalid capture manifest');
    return value;
  }
  async getItem(input: string) {
    const key = this.key(input);
    let manifest = await this.manifest(key);
    for (let attempt = 0; attempt < 2 && manifest; attempt++) {
      const chunks = await Promise.all(Array.from({ length: manifest.count }, (_, i) => this.storage.getItem(key + '.' + manifest!.generation + '.' + i)));
      if (chunks.every(chunk => chunk !== null)) return chunks.join('');
      // A different writer may have replaced the pointer and cleaned the old chunks.
      // Retry only when the pointer changed; never hide a genuinely incomplete capture.
      const next = await this.manifest(key);
      if (!next) return null;
      if (next.generation === manifest.generation && next.count === manifest.count) throw new Error('Incomplete capture');
      manifest = next;
    }
    if (manifest) throw new Error('Incomplete capture');
    return null;
  }
  async setItem(input: string, value: string) {
    const key = this.key(input), previous = await this.manifest(key), generation = this.uuid();
    const points = Array.from(value), chunks: string[] = [];
    for (let i = 0; i < points.length; i += 400) chunks.push(points.slice(i, i + 400).join(''));
    if (!chunks.length) chunks.push('');
    if (chunks.length > this.maxChunks || !/^[a-zA-Z0-9-]{1,64}$/.test(generation)) throw new Error('Capture too large');
    try {
      for (let i = 0; i < chunks.length; i++) await this.storage.setItem(key + '.' + generation + '.' + i, chunks[i]);
      await this.storage.setItem(key, JSON.stringify({ generation, count: chunks.length }));
    } catch (e) {
      // An uncertain pointer write may already have committed. Do not delete its chunks.
      throw e;
    }
    if (previous) await this.removeChunks(key, previous);
  }
  private async removeChunks(key: string, m: { generation: string; count: number }) {
    await Promise.all(Array.from({ length: m.count }, (_, i) => this.storage.removeItem(key + '.' + m.generation + '.' + i).catch(() => undefined)));
  }
  async removeItem(input: string) {
    const key = this.key(input), previous = await this.manifest(key);
    await this.storage.removeItem(key);
    if (previous) await this.removeChunks(key, previous);
  }
}
