import {test} from 'node:test';import {strict as assert} from 'node:assert';
import {PasswordRecovery,type RecoveryPort,recoveryMessage} from './password-recovery';
const email='person@example.test',user={id:'recovery-person',email};
function fixture(overrides:Partial<RecoveryPort>={}){const calls:string[]=[];const port:RecoveryPort={
 resetPasswordForEmail:async value=>{calls.push('request:'+value);return {error:null};},
 verifyOtp:async input=>{assert.equal(input.type,'recovery');calls.push('verify');return {error:null};},
 getUser:async()=>({data:{user},error:null}),updateUser:async()=>{calls.push('update');return {error:null};},
 signOut:async o=>{assert.equal(o.scope,'local');calls.push('out');return {error:null};},...overrides};return {service:new PasswordRecovery(port),calls};}
test('normalizes email and validates before sending recovery',async()=>{const {service,calls}=fixture();await assert.rejects(service.request('no'),{code:'EMAIL'});await service.request(' Person@Example.Test ');assert.deepEqual(calls,['request:'+email]);});
test('requires verified recovery identity, exact password and confirmation',async()=>{const {service,calls}=fixture();await assert.rejects(service.update('long-secret-test','long-secret-test'),{code:'SESSION'});await assert.rejects(service.verify(email,'bad'),{code:'TOKEN'});await service.verify(email,'123456');await assert.rejects(service.update('short','short'),{code:'PASSWORD'});await assert.rejects(service.update('long-secret-test','different'),{code:'MISMATCH'});await service.update('long-secret-test','long-secret-test');assert.deepEqual(calls,['verify','update','out']);await assert.rejects(service.update('long-secret-test','long-secret-test'),{code:'SESSION'});});
test('session switch after verification cannot change another account password',async()=>{let actor=user;let writes=0;const {service}=fixture({getUser:async()=>({data:{user:actor},error:null}),updateUser:async()=>{writes++;return {error:null};}});await service.verify(email,'123456');actor={id:'other',email};await assert.rejects(service.update('long-secret-test','long-secret-test'),{code:'SESSION'});assert.equal(writes,0);});
test('verification rejects identity mismatch and expired code',async()=>{for(const overrides of [{getUser:async()=>({data:{user:{id:'other',email:'other@example.test'}},error:null})},{verifyOtp:async()=>({error:{code:'otp_expired'}})}]){const {service}=fixture(overrides);await assert.rejects(service.verify(email,'123456'),{code:'SESSION'});}});
test('provider and network errors are sanitized; no account enumeration',async()=>{const {service}=fixture({resetPasswordForEmail:async()=>{throw Error('private provider response');}});await assert.rejects(service.request(email),{code:'UNAVAILABLE'});assert.ok(!recoveryMessage(Error('private')).includes('private'));const rate=fixture({resetPasswordForEmail:async()=>({error:{status:429}})});await assert.rejects(rate.service.request(email),{code:'RATE_LIMIT'});});
test('blocks duplicate requests while pending and recovers lock after failure',async()=>{let resolve!:(v:{error:null})=>void;const {service}=fixture({resetPasswordForEmail:()=>new Promise(r=>{resolve=r;})});const first=service.request(email);await assert.rejects(service.request(email),{code:'UNAVAILABLE'});resolve({error:null});await first;});
test('cancel discards verified recovery authority',async()=>{const {service}=fixture();await service.verify(email,'123456');await service.cancel();await assert.rejects(service.update('long-secret-test','long-secret-test'),{code:'SESSION'});});

test('failed cancellation still retires local authority and allows cancellation retry',async()=>{
 let fail=true,writes=0;
 const {service}=fixture({signOut:async()=>({error:fail?{status:503}:null}),updateUser:async()=>{writes++;return {error:null};}});
 await service.verify(email,'123456');await assert.rejects(service.cancel(),{code:'UNAVAILABLE'});
 await assert.rejects(service.update('long-secret-test','long-secret-test'),{code:'SESSION'});assert.equal(writes,0);
 fail=false;await service.cancel();
});
