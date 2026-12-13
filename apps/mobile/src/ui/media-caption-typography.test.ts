import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
test('registered media caption keeps its complete conditional and child with primary reading role',()=>{
  assert.equal(source.split('{entry.caption?<Text variant="bodyLarge">{entry.caption}</Text>:null}').length-1,1);
});
test('existing primary reading ramp remains 16/24',()=>{
  assert.equal(typography.bodyLarge.fontSize,16);
  assert.equal(typography.bodyLarge.lineHeight,24);
});
