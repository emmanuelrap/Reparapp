import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('local draft feedback follows current record and settings edits',()=>{
 for(const file of ['RecordEditor.tsx','BusinessSettingsScreen.tsx']){
  const s=readFileSync(new URL(`./${file}`,import.meta.url),'utf8');
  assert.match(s,/latest\.current===next\)\{?(?:(?:setUnconfirmedCapture|setUnconfirmedEdit)\(false\);)?setDraftError\(''\)/);
  assert.match(s,/catch\(e=>\{if\(alive\.current&&latest\.current===next\)\{.{0,500}else setDraftError\(/);
  assert.match(s,file==='RecordEditor.tsx'?/:error\|\|draftError\}/:/error=\{error\|\|draftError\}/);
 }
});
