import test from 'node:test';import assert from 'node:assert/strict';
import {validateSignup,webConfirmationRedirect,WorkerSignup} from './worker-signup';
test('signup validation happens before starting owner flow and never submits invalid credentials',async()=>{
 let started=0,calls=0;const signup=new WorkerSignup({signUp:async()=>{calls++;return {data:{},error:null};}});
 const start=async(email:string,password:string)=>{validateSignup(email,password);started++;await signup.submit(email,password);};
 await assert.rejects(start('',''));assert.equal(started,0);assert.equal(calls,0);
 await assert.rejects(start('test@example.invalid','short'));assert.equal(started,0);assert.equal(calls,0);
 assert.equal(validateSignup(' TEST@example.invalid ','not-a-real-secret').email,'test@example.invalid');
});
test('resend confirmation normalizes email, never asks for password and reports rate limits',async()=>{
 let input:unknown;const signup=new WorkerSignup({signUp:async()=>({data:null,error:null}),resend:async r=>{input=r;return {error:null};}});
 assert.equal(await signup.resend(' TEST@example.invalid '),'check_email_or_sign_in');assert.deepEqual(input,{type:'signup',email:'test@example.invalid'});await assert.rejects(signup.resend('bad'),{code:'VALIDATION_ERROR'});
 await assert.rejects(new WorkerSignup({signUp:async()=>({data:null,error:null}),resend:async()=>({error:{status:429}})}).resend('test@example.invalid'),{code:'RATE_LIMIT'});
 await assert.rejects(new WorkerSignup({signUp:async()=>({data:null,error:null})}).resend('test@example.invalid'),{code:'SETUP_REQUIRED'});
});

test('HTTPS signup and resend explicitly select the same origin root',async()=>{
 const actual:unknown[]=[];const url='https://app.example.invalid';
 const signup=new WorkerSignup({signUp:async input=>{actual.push(input);return {data:null,error:null};},resend:async input=>{actual.push(input);return {error:null};}},webConfirmationRedirect(url));
 await signup.submit('qa@example.invalid','unique-pass-fixture');await signup.resend('qa@example.invalid');
 const options={emailRedirectTo:url+'/'};
 assert.deepEqual(actual,[{email:'qa@example.invalid',password:'unique-pass-fixture',options},{type:'signup',email:'qa@example.invalid',options}]);
 for(const origin of [undefined,'http://localhost:8081','https://app.example.invalid/some-path','https://user@app.example.invalid','invalid'])assert.equal(webConfirmationRedirect(origin),undefined);
});
