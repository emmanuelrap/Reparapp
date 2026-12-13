import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('media draft errors are scoped to the current edit and do not hide other errors',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/current\.current===next\)\{setUnconfirmedDraft\(null\);setDraftError\(''\)/);
 assert.match(s,/current\.current===next&&!reportConflict\(e\)\)setDraftError\(mediaMessage\(e\)\)/);
 assert.match(s,/error=\{error\|\|draftError\}/);
 assert.match(s,/setError\(currentError=>currentError\|\|mediaMessage\(e\)\)/);
});
