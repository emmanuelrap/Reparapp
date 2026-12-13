import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { AuthClientError, SupabaseAuthService, authErrorMessage, type AuthPort } from './supabase-auth';

const person = { id: 'test-identity', email: 'person@example.test' };
function port(overrides: Partial<AuthPort> = {}): AuthPort {
  return {
    signInWithPassword: async () => ({ data: { user: person }, error: null }),
    getSession: async () => ({ data: { session: {} }, error: null }),
    getUser: async () => ({ data: { user: person }, error: null }),
    signOut: async () => ({ error: null }),
    ...overrides,
  };
}
const input = { identifier: 'person@example.test', password: ' password ' };
test('hung local cleanup cannot keep invalid session restoration or logout pending forever',async()=>{
 for(const operation of ['restore','signOut'] as const){
  let finish!:(value:{error:null})=>void,calls=0;
  const service=new SupabaseAuthService(port({getUser:async()=>({data:{user:null},error:{status:401}}),signOut:()=>{calls++;return new Promise(resolve=>{finish=resolve;});}}),5);
  const pending=service[operation]();
  const result=await Promise.race([pending.then(()=> 'success',e=>e instanceof AuthClientError?e.code:'unexpected'),new Promise<string>(resolve=>setTimeout(()=>resolve('still pending'),50))]);
  finish({error:null});await pending.catch(()=>{});
  assert.equal(result,'UNAVAILABLE');assert.equal(calls,1);
 }
});
test('transient restore failure retains stored session and retries authoritative identity',async()=>{
 let attempts=0,cleared=0;
 const service=new SupabaseAuthService(port({getSession:async()=>({data:{session:{user:{id:'untrusted'}}},error:null}),getUser:async()=>{if(++attempts===1)throw new TypeError('offline');return {data:{user:person},error:null};},signOut:async()=>{cleared++;return {error:null};}}));
 await assert.rejects(service.restore(),{code:'UNAVAILABLE'});
 assert.deepEqual(await service.restore(),person);assert.equal(attempts,2);assert.equal(cleared,0);
});
test('real login normalizes email but preserves password and returns no workshop roles', async () => {
  const service = new SupabaseAuthService(port({ signInWithPassword: async value => {
    assert.deepEqual(value, { email: input.identifier, password: input.password });
    return { data: { user: { ...person, role: 'ignored' } }, error: null };
  } }));
  assert.deepEqual(await service.signIn({ ...input, identifier: ' PERSON@EXAMPLE.TEST ' }), person);
});
test('username, invalid email and empty password are rejected before SDK call', async () => {
  const service = new SupabaseAuthService(port({ signInWithPassword: async () => { throw new Error('SDK must not run'); } }));
  for (const value of [{ ...input, identifier: 'owner' }, { ...input, identifier: 'person@' }, { ...input, password: '' }]) {
    await assert.rejects(service.signIn(value), { code: 'EMAIL_REQUIRED' });
  }
});
test('SDK credential, confirmation and rate errors have sanitized categories', async () => {
  for (const [error, code] of [
    [{ code: 'invalid_credentials' }, 'CREDENTIALS'],
    [{ code: 'email_not_confirmed' }, 'UNCONFIRMED'],
    [{ status: 429 }, 'RATE_LIMIT'],
    [{ status: 500 }, 'UNAVAILABLE'],
  ] as const) {
    const service = new SupabaseAuthService(port({ signInWithPassword: async () => ({ data: { user: null }, error }) }));
    await assert.rejects(service.signIn(input), { code });
  }
});
test('unexpected exceptions and absent login identity fail closed', async () => {
  for (const auth of [
    port({ signInWithPassword: async () => { throw new Error('sensitive backend detail'); } }),
    port({ signInWithPassword: async () => ({ data: { user: null }, error: null }) }),
  ]) await assert.rejects(new SupabaseAuthService(auth).signIn(input), { code: 'UNAVAILABLE' });
  assert.ok(!authErrorMessage(new Error('sensitive detail')).includes('sensitive'));
});
test('absent persisted session does not query user', async () => {
  assert.equal(await new SupabaseAuthService(port({
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => { throw new Error('must not run'); },
  })).restore(), null);
});
test('restoration uses server-validated identity rather than stored identity', async () => {
  assert.deepEqual(await new SupabaseAuthService(port({
    getSession: async () => ({ data: { session: { user: { id: 'untrusted' } } }, error: null }),
  })).restore(), person);
});
test('invalid restored session is cleared locally', async () => {
  for (const error of [{ status: 401 }, { status: 403 }, null]) {
    let cleared = false;
    assert.equal(await new SupabaseAuthService(port({
      getUser: async () => ({ data: { user: null }, error }),
      signOut: async options => { assert.equal(options.scope, 'local'); cleared = true; return { error: null }; },
    })).restore(), null);
    assert.ok(cleared);
  }
});
test('network and storage errors do not authenticate from persisted data', async () => {
  for (const auth of [
    port({ getSession: async () => { throw new Error('storage unavailable'); } }),
    port({ getUser: async () => ({ data: { user: person }, error: { status: 503 } }) }),
    port({ getUser: async () => { throw new Error('network failure'); } }),
    port({ getUser: async () => ({ data: { user: null }, error: { status: 401 } }), signOut: async () => ({ error: { status: 500 } }) }),
  ]) await assert.rejects(new SupabaseAuthService(auth).restore(), { code: 'UNAVAILABLE' });
});
test('sign out affects current session only and reports failure', async () => {
  await new SupabaseAuthService(port({ signOut: async options => {
    assert.deepEqual(options, { scope: 'local' }); return { error: null };
  } })).signOut();
  await assert.rejects(new SupabaseAuthService(port({ signOut: async () => ({ error: { status: 500 } }) })).signOut(), AuthClientError);
});

test('hung restoration storage or identity read releases UI without signing out or adopting persisted data',async()=>{
 for(const operation of ['getSession','getUser'] as const){
  let calls=0,signouts=0;
  const service=new SupabaseAuthService(port({[operation]:()=>{calls++;return new Promise<never>(()=>{});},signOut:async()=>{signouts++;return {error:null};}}),5);
  await assert.rejects(service.restore(),{code:'UNAVAILABLE'});
  assert.equal(calls,1);assert.equal(signouts,0);
 }
});

test('late identity response does not turn an expired restoration attempt into success',async()=>{
 let finish!:(value:{data:{user:typeof person};error:null})=>void;
 const service=new SupabaseAuthService(port({getUser:()=>new Promise(resolve=>{finish=resolve;})}),5);
 const attempt=service.restore();await assert.rejects(attempt,{code:'UNAVAILABLE'});
 finish({data:{user:person},error:null});await assert.rejects(attempt,{code:'UNAVAILABLE'});
});
