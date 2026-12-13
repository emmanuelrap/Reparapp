import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
const source=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');
// Wiring guards complement adapter tests and the real browser journey; not mounted UI tests.
test('business switch discards selection, refreshes memberships and remounts navigation by actor/business',()=>{
 const text=source('./WorkshopApp.tsx');
 assert.match(text,/const resetAccess = \(\) => \{ setSelected\(null\); resource.retry\(\); \}/);
 assert.match(text,/const account = resource.loading \? undefined : resource.data/);
 assert.match(text,/useRemoteResource\(load, false\)/);
 assert.match(text,/key=\{actorId \+ ':' \+ workshop.id\}/);
 assert.match(text,/account.workshops.some\(w => w.id === selected\)/);
 assert.match(text,/entry\('Cambiar negocio o local', 'swap-horizontal', resetAccess\)/);
});
test('identity restore results are generation-guarded and do not import persisted roles',()=>{
 const text=source('./SupabaseAuthApp.tsx');
 assert.match(text,/const version = \+\+request.current/);
 assert.match(text,/if \(request.current === version\)/);
 assert.match(text,/event === 'SIGNED_OUT'.*request.current\+\+; validatedActor.current = null; setPerson\(null\)/);
 assert.match(text,/session\?\.user.id !== validatedActor.current/);
 assert.match(source('./useRemoteResource.ts'),/if \(!controller.signal.aborted\) setState/);
});
