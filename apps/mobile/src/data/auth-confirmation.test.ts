import {test} from 'node:test';import assert from 'node:assert/strict';
import {readConfirmationLink,verifyConfirmation,type ConfirmationPort} from './auth-confirmation';
const id='00000000-0000-4000-8000-000000000001';
const port:ConfirmationPort={getUser:async()=>({data:{user:{id,email_confirmed_at:'2026-10-07T12:00:00Z'}},error:null})};
test('extracts confirmation only, removes credentials from both URL locations, preserves unrelated parameters',()=>{
 const result=readConfirmationLink('https://app.example/?view=home&refresh_token=synthetic#access_token=synthetic&type=signup&refresh_token=synthetic&expires_in=3600');
 assert.deepEqual(result.link,{kind:'verify',token:'synthetic'});assert.equal(result.cleanUrl,'https://app.example/?view=home');
 const invite='https://app.example/#worker-invite=synthetic';assert.deepEqual(readConfirmationLink(invite),{link:null,cleanUrl:invite});
});
test('URL success flags never establish confirmation; reject duplicates and unrelated token types',()=>{
 for(const fragment of ['type=signup','access_token=x&type=magiclink','access_token=x&type=signup&type=signup','access_token=x&access_token=y&type=signup','refresh_token=x']){
  const r=readConfirmationLink('https://app.example/#'+fragment);assert.notEqual(r.link?.kind,'verify');
 }
 assert.equal(readConfirmationLink('https://app.example/#access_token=x&type=recovery').link?.kind,'recovery');
 const error=readConfirmationLink('https://app.example/#error=access_denied&error_code=otp_expired&error_description=private');assert.equal(error.link?.kind,'expired');assert.equal(error.cleanUrl,'https://app.example/');
});
test('only authoritative confirmed user gives success; requests do not create or persist a session',async()=>{
 const link={kind:'verify' as const,token:'synthetic'};assert.equal(await verifyConfirmation(port,link),'success');
 for(const user of [null,{id},{id,email_confirmed_at:'invalid'},{id:'bad',email_confirmed_at:'2026-10-07T12:00:00Z'}])assert.equal(await verifyConfirmation({getUser:async()=>({data:{user},error:null})},link),'invalid');
});
test('expired, provider, and network failures are sanitized with no success fallback',async()=>{
 const link={kind:'verify' as const,token:'synthetic'};
 assert.equal(await verifyConfirmation({getUser:async()=>({data:{user:null},error:{status:401}})},link),'expired');
 assert.equal(await verifyConfirmation({getUser:async()=>({data:{user:null},error:{status:503}})},link),'unavailable');
 assert.equal(await verifyConfirmation({getUser:async()=>{throw Error('private response');}},link),'unavailable');
 for(const kind of ['expired','invalid','recovery'] as const)assert.equal(await verifyConfirmation({getUser:async()=>{throw Error('must not call');}},{kind}),kind);
});
test('a stalled verification remains unconfirmed and offers retry instead of infinite loading',async()=>{
 assert.equal(await verifyConfirmation({getUser:()=>new Promise(()=>{})},{kind:'verify',token:'synthetic'},5),'unavailable');
});

test('standalone provider error descriptions are handled and removed without exposing their text',()=>{
 for(const href of ['https://app.example/?view=home&error_description=synthetic-private','https://app.example/?view=home#error_description=synthetic-private']){
  const result=readConfirmationLink(href);assert.equal(result.link?.kind,'invalid');assert.equal(result.cleanUrl,'https://app.example/?view=home');
 }
});
