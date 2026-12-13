import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developmentLogin } from './development-login';
const signal=new AbortController().signal;
test('login defaults never fetch in production, demo or remote origin',async()=>{
 let calls=0;const request=(async()=>{calls++;return new Response('{}');}) as typeof fetch;
 for(const [dev,mode,origin] of [[false,'supabase','http://localhost:8081'],[true,'demo','http://localhost:8081'],[true,'supabase','http://example.invalid'],[true,'supabase','https://localhost:8081']] as const)assert.equal(await developmentLogin(dev,mode,origin,signal,request),null);
 assert.equal(calls,0);
});
test('local defaults accept only synthetic account and preserve cancellation',async()=>{
 let requested='';const request=(async(url,init)=>{requested=String(url);assert.equal(init?.signal,signal);assert.equal(init?.cache,'no-store');return new Response(JSON.stringify({identifier:'propietario.prueba@example.com',password:'fictional-test-value'}));}) as typeof fetch;
 const value=await developmentLogin(true,'supabase','http://localhost:8081',signal,request);assert.equal(value?.identifier,'propietario.prueba@example.com');assert.ok(value?.password);assert.equal(requested,'http://localhost:8081/__dev/login-defaults');
});
test('failure or mismatched account leaves ordinary manual login available',async()=>{
 for(const response of [new Response('{}',{status:404}),new Response(JSON.stringify({identifier:'other@example.com',password:'fictional-test-value'})),new Response('bad')])assert.equal(await developmentLogin(true,'supabase','http://localhost:8081',signal,(async()=>response) as typeof fetch),null);
 assert.equal(await developmentLogin(true,'supabase','http://localhost:8081',signal,async()=>{throw Error('network');}),null);
});
