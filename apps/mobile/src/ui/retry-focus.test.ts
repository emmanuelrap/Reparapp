import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';
import {RetryFocus} from './retry-focus';
const origin={} as Element;
test('initial loading and refresh do not own focus',()=>{const f=new RetryFocus();assert.equal(f.settle(true,''),undefined);assert.equal(f.settle(false,'Error'),undefined);});
test('retry waits for settlement and identical failure still owns a result',()=>{const f=new RetryFocus();f.arm(origin,'Error');assert.equal(f.settle(false,'Error'),undefined);assert.equal(f.settle(true,''),undefined);assert.deepEqual(f.settle(false,'Error'),{origin,failed:true});assert.equal(f.settle(false,'Error'),undefined);});
test('successful retry returns to content even if completion was batched',()=>{const f=new RetryFocus();f.arm(null,'Error');assert.deepEqual(f.settle(false,''),{origin:null,failed:false});});
test('leaving the route cancels late focus and a new retry owns only its current origin',()=>{const f=new RetryFocus();f.arm(origin,'Error');f.settle(true,'');f.cancel();assert.equal(f.settle(false,''),undefined);const next={} as Element;f.arm(next,'Error');f.settle(true,'');assert.deepEqual(f.settle(false,'Nuevo error'),{origin:next,failed:true});});
test('attention read retries retain persistent targets and field retries use shared feedback',()=>{
 const ui=readFileSync(new URL('./AttentionScreen.tsx',import.meta.url),'utf8'),state=readFileSync(new URL('./AttentionReadState.tsx',import.meta.url),'utf8');
 assert.equal((ui.match(/<AttentionReadState/g)??[]).length,3);assert.equal((ui.match(/validationAttempt=\{validationAttempt\}/g)??[]).length,2);
 assert.match(state,/focus.cancel\(\)/);assert.match(state,/result.failed\?errorId:headingId/);assert.match(state,/<View nativeID=\{errorId\}/);
});
test('successful discard removes only the obsolete field feedback after clearing the capture',()=>{
 const ui=readFileSync(new URL('./AttentionScreen.tsx',import.meta.url),'utf8');
 const discard=ui.slice(ui.indexOf('const discardDraft='),ui.indexOf('useEffect(()=>{let active=true;setReady(false)'));
 assert.match(discard,/await drafts.clear\([\s\S]*setDate\(''\);setField\(''\)/);
 assert.match(discard,/catch\{[\s\S]*?setDraftError\('No se pudo descartar/);
});
