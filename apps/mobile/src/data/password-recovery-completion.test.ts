import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {PasswordRecovery,type RecoveryPort,recoveryMessage} from './password-recovery';

const email='recovery@example.test',user={id:'recovery-fixture',email};
const password='fictional-password-only';

test('retry after confirmed password update and failed signout never updates twice',async()=>{
 let writes=0,closes=0;
 const port:RecoveryPort={
  resetPasswordForEmail:async()=>({error:null}),
  verifyOtp:async()=>({error:null}),getUser:async()=>({data:{user},error:null}),
  updateUser:async()=>{writes++;return {error:null};},
  signOut:async()=>({error:++closes===1?{status:503}:null}),
 };
 const service=new PasswordRecovery(port);
 await service.verify(email,'123456');
 await assert.rejects(service.update(password,password),{code:'SIGN_OUT'});
 // A retry must not send an already confirmed credential update again.
 await service.update(password,password);
 assert.equal(writes,1);
 assert.equal(closes,2);
});

function partial(){
 let actor:typeof user|null=user,writes=0,closes=0,fail=true;
 const port:RecoveryPort={resetPasswordForEmail:async()=>({error:null}),verifyOtp:async()=>({error:null}),
  getUser:async()=>({data:{user:actor},error:null}),
  updateUser:async()=>{writes++;return {error:null};},
  signOut:async()=>{closes++;return {error:fail?{status:503}:null};}};
 const service=new PasswordRecovery(port);
 return {service,counts:()=>({writes,closes}),setActor:(value:typeof actor)=>{actor=value;},allowClose:()=>{fail=false;}};
}

test('explicit completion retries only local signout, not credentials or another code',async()=>{
 const f=partial();await f.service.verify(email,'123456');
 const error=await f.service.update(password,password).catch(e=>e);
 assert.equal(error.code,'SIGN_OUT');assert.match(recoveryMessage(error),/ya se actualizó/);
 await assert.rejects(f.service.request(email),{code:'SIGN_OUT'});
 await assert.rejects(f.service.verify(email,'123456'),{code:'SIGN_OUT'});
 await assert.rejects(f.service.finish(),{code:'SIGN_OUT'});
 f.allowClose();await f.service.finish();
 assert.deepEqual(f.counts(),{writes:1,closes:3});
 await assert.rejects(f.service.finish(),{code:'SESSION'});
 await assert.rejects(f.service.update(password,password),{code:'SESSION'});
});

test('completion after account switch cannot close the other identity',async()=>{
 const f=partial();await f.service.verify(email,'123456');
 await assert.rejects(f.service.update(password,password),{code:'SIGN_OUT'});
 f.setActor({id:'another-fixture',email});f.allowClose();
 await assert.rejects(f.service.finish(),{code:'SESSION'});
 assert.deepEqual(f.counts(),{writes:1,closes:1});
});

test('completion recognizes a session already closed without signing out again',async()=>{
 const f=partial();await f.service.verify(email,'123456');
 await assert.rejects(f.service.update(password,password),{code:'SIGN_OUT'});
 f.setActor(null);await f.service.finish();
 assert.deepEqual(f.counts(),{writes:1,closes:1});
});

test('cancel retires both verified and confirmed-update local authority',async()=>{
 const f=partial();await f.service.verify(email,'123456');
 await assert.rejects(f.service.update(password,password),{code:'SIGN_OUT'});
 await assert.rejects(f.service.cancel(),{code:'UNAVAILABLE'});
 await assert.rejects(f.service.finish(),{code:'SESSION'});
 f.allowClose();await f.service.cancel();
 assert.deepEqual(f.counts(),{writes:1,closes:3});
});
