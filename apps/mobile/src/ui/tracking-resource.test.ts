import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The formatter is an effect dependency: an inline function causes a fetch/render loop.
for(const [file,formatter] of [['CustomerTrackingPanel.tsx','linkReadError'],['CustomerTrackingScreen.tsx','trackingReadError']]){
 test(`${file} keeps the remote error formatter outside render`,()=>{
  const source=readFileSync(new URL(file,import.meta.url),'utf8');
  assert.match(source,new RegExp(`function ${formatter}\\(`));
  assert.match(source,new RegExp(`useRemoteResource\\(load,false,${formatter}\\)`));
  assert.ok(source.indexOf(`function ${formatter}`)<source.indexOf('export function'));
 });
}
