import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {validateSignup,WorkerSignup} from './worker-signup';
import {PasswordRecovery,type RecoveryPort,recoveryMessage,RecoveryError} from './password-recovery';

const email='password-policy@example.test';
test('signup accepts eight lowercase characters, preserves exact input and rejects local boundaries',async()=>{
 const password='a'.repeat(8);let sent:unknown;
 assert.equal(validateSignup(email,password).password,password);
 assert.equal(validateSignup(email,' '+password+' ').password,' '+password+' ');
 assert.equal(validateSignup(email,'a'.repeat(128)).password.length,128);
 for(const value of ['a'.repeat(7),'a'.repeat(129)])assert.throws(()=>validateSignup(email,value),{code:'VALIDATION_ERROR',field:'password'});
 await new WorkerSignup({signUp:async input=>{sent=input;return {data:null,error:null};}}).submit(email,password);
 assert.deepEqual(sent,{email,password});
});

test('recovery uses the same eight-character policy before any synthetic password write',async()=>{
 const written:string[]=[];
 const port:RecoveryPort={resetPasswordForEmail:async()=>({error:null}),verifyOtp:async()=>({error:null}),
  getUser:async()=>({data:{user:{id:'policy-fixture',email}},error:null}),
  updateUser:async input=>{written.push(input.password);return {error:null};},signOut:async()=>({error:null})};
 const service=new PasswordRecovery(port);await service.verify(email,'1'.repeat(8));
 await assert.rejects(service.update('a'.repeat(7),'a'.repeat(7)),{code:'PASSWORD'});
 await assert.rejects(service.update('a'.repeat(129),'a'.repeat(129)),{code:'PASSWORD'});
 assert.deepEqual(written,[]);
 await service.update('a'.repeat(8),'a'.repeat(8));assert.deepEqual(written,['a'.repeat(8)]);
 assert.match(recoveryMessage(new RecoveryError('PASSWORD')),/8.*128/);
});

test('owner, worker and recovery fields show their shared password requirement next to the input',()=>{
 for(const name of ['OwnerRegistrationScreen','WorkerInvitationScreen','PasswordRecoveryScreen']){
  const source=readFileSync(new URL(`../ui/${name}.tsx`,import.meta.url),'utf8');
  assert.match(source,/helper=\{accountPasswordHint\}/);
  assert.doesNotMatch(source,/12 a 128|12 y 128/);
 }
});
