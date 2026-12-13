import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('media preparation checks cancellation before persisting output',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/if\(abort\.signal\.aborted\|\|!active\.current\)return;try\{await persist\(\{\.\.\.sourceDraft,prepared\}\)/);
});

test('native preparation checks cancellation after hashing before copying',()=>{
 const s=readFileSync(new URL('../data/media-runtime.native.ts',import.meta.url),'utf8');
 assert.match(s,/sha256: await hash\(bytes\)[\s\S]*?validatePrepared\(prepared\);\s*if \(signal\.aborted\) throw new MediaError\('PREPARE'\);\s*const target = new File/);
});
