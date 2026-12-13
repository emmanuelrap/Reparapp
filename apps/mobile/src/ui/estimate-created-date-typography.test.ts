import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {typography} from '../theme/tokens';
const source=readFileSync(new URL('./JobEstimatesPanel.tsx',import.meta.url),'utf8');
test('estimate creation date keeps its complete opaque formatter expression with metadata role',()=>{
  assert.equal(source.split('<Text variant="bodySmall">{workshopDate(e.created_at,timezone)}</Text>').length-1,1);
});
test('existing metadata ramp remains 14/20 without evaluating date formatting',()=>{
  assert.equal(typography.bodySmall.fontSize,14);
  assert.equal(typography.bodySmall.lineHeight,20);
});
