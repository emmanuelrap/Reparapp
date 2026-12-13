import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {test} from 'node:test';
test('late media selection attempts owned cleanup before any draft or preparation',()=>{
 const s=readFileSync(new URL('./JobMediaPanel.tsx',import.meta.url),'utf8');
 assert.match(s,/if\(!active\.current\)\{try\{await runtime\.cleanup\(scope,next\);\}catch\{[^}]*\}return;\}[\s\S]*?await persist\(next\);[\s\S]*?if\(!active\.current\)return;await prepare\(next\)/);
});
