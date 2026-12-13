import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {PasswordRecovery,type RecoveryPort,recoveryMessage,RecoveryError} from './password-recovery';

const email='length-fixture@example.test';
function fixture(){
 const seen:string[]=[];
 const port:RecoveryPort={resetPasswordForEmail:async()=>({error:null}),
  verifyOtp:async input=>{seen.push(input.token);assert.equal(input.type,'recovery');return {error:null};},
  getUser:async()=>({data:{user:{id:'length-fixture',email}},error:null}),
  updateUser:async()=>{throw Error('No credential writes in length fixture');},signOut:async()=>({error:null})};
 return {service:new PasswordRecovery(port),seen};
}

test('recovery forwards the complete configured-length email code, including eight digits and leading zero',async()=>{
 for(const length of [6,7,8,9,10]){
  const {service,seen}=fixture(),code='0'+'7'.repeat(length-1);
  await service.verify(email,code);
  assert.deepEqual(seen,[code]);
 }
});

test('malformed and unsupported-length recovery codes never reach the provider',async()=>{
 const {service,seen}=fixture();
 for(const code of ['', '7'.repeat(5),'7'.repeat(11),'7777a777','7777 777','７'.repeat(8)])
  await assert.rejects(service.verify(email,code),{code:'TOKEN'});
 assert.deepEqual(seen,[]);
});

test('recovery UI capacity uses the service limit instead of truncating at six digits',()=>{
 const source=readFileSync(new URL('../ui/PasswordRecoveryScreen.tsx',import.meta.url),'utf8');
 assert.match(source,/maxLength=\{recoveryCodeMaxLength\}/);
 assert.doesNotMatch(source,/maxLength=\{6\}/);
 assert.match(source,/helper="Introduce todos los dígitos del código que recibiste\."/);
 assert.doesNotMatch(recoveryMessage(new RecoveryError('TOKEN')),/seis dígitos/);
});
