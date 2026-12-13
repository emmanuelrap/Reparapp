import type {AuthPerson} from './supabase-auth';
import {teamEmail} from '../domain/worker-team';
import {validAccountPassword,accountPasswordHint} from '../domain/account-password';
type Result={error:{code?:string;status?:number}|null};
export const recoveryCodeMinLength=6,recoveryCodeMaxLength=10;
export interface RecoveryPort{
 resetPasswordForEmail(email:string):Promise<Result>;
 verifyOtp(input:{email:string;token:string;type:'recovery'}):Promise<Result>;
 getUser():Promise<Result&{data:{user:AuthPerson|null}}>;
 updateUser(input:{password:string}):Promise<Result>;
 signOut(options:{scope:'local'}):Promise<Result>;
}
export class RecoveryError extends Error{constructor(public code:'EMAIL'|'TOKEN'|'PASSWORD'|'MISMATCH'|'SESSION'|'RATE_LIMIT'|'UNAVAILABLE'|'SIGN_OUT'){super(code);}}
export function recoveryMessage(e:unknown){return e instanceof RecoveryError?{
 EMAIL:'Escribe un correo válido.',TOKEN:'Escribe el código numérico completo que recibiste por correo.',PASSWORD:accountPasswordHint,
 MISMATCH:'Las contraseñas no coinciden.',SESSION:'El código expiró o la sesión cambió. Solicita otro código.',
 RATE_LIMIT:'Espera unos minutos antes de intentar otra vez.',UNAVAILABLE:'No se pudo completar la recuperación. Revisa tu conexión e intenta de nuevo.',
 SIGN_OUT:'La contraseña ya se actualizó, pero no pudimos cerrar la sesión. Intenta finalizar la recuperación; no vuelvas a cambiarla.',
}[e.code]:'No se pudo completar la recuperación. Revisa tu conexión e intenta de nuevo.';}
function checked(r:Result){if(r.error)throw new RecoveryError(r.error.status===429?'RATE_LIMIT':r.error.code==='otp_expired'?'SESSION':r.error.code==='weak_password'?'PASSWORD':'UNAVAILABLE');}
// Credentials never enter local drafts, receipts or operation journals.
export class PasswordRecovery{
 private actor:string|null=null;private updatedActor:string|null=null;private busy=false;
 constructor(private port:RecoveryPort){}
 private async run(action:()=>Promise<void>){if(this.busy)throw new RecoveryError('UNAVAILABLE');this.busy=true;
  try{await action();}catch(e){throw e instanceof RecoveryError?e:new RecoveryError('UNAVAILABLE');}finally{this.busy=false;}}
 request(email:string){return this.run(async()=>{if(this.updatedActor)throw new RecoveryError('SIGN_OUT');email=email.trim().toLowerCase();if(!teamEmail(email))throw new RecoveryError('EMAIL');checked(await this.port.resetPasswordForEmail(email));});}
 verify(email:string,token:string){return this.run(async()=>{
  if(this.updatedActor)throw new RecoveryError('SIGN_OUT');
  email=email.trim().toLowerCase();token=token.trim();if(!teamEmail(email))throw new RecoveryError('EMAIL');if(!/^\d+$/.test(token)||token.length<recoveryCodeMinLength||token.length>recoveryCodeMaxLength)throw new RecoveryError('TOKEN');
  this.actor=null;checked(await this.port.verifyOtp({email,token,type:'recovery'}));const r=await this.port.getUser();checked(r);
  if(!r.data.user||r.data.user.email?.toLowerCase()!==email)throw new RecoveryError('SESSION');this.actor=r.data.user.id;
 });}
 update(password:string,confirmation:string){return this.run(async()=>{
  if(this.updatedActor){await this.finishUpdate();return;}
  if(!validAccountPassword(password))throw new RecoveryError('PASSWORD');if(password!==confirmation)throw new RecoveryError('MISMATCH');
  const r=await this.port.getUser();checked(r);if(!this.actor||r.data.user?.id!==this.actor)throw new RecoveryError('SESSION');
  checked(await this.port.updateUser({password}));this.updatedActor=this.actor;this.actor=null;await this.finishUpdate();
 });}
 private async finishUpdate(){
  if(!this.updatedActor)throw new RecoveryError('SESSION');
  try{
   const r=await this.port.getUser();checked(r);
   if(r.data.user&&r.data.user.id!==this.updatedActor){this.updatedActor=null;throw new RecoveryError('SESSION');}
   if(r.data.user)checked(await this.port.signOut({scope:'local'}));
   this.updatedActor=null;
  }catch(e){throw e instanceof RecoveryError&&e.code==='SESSION'?e:new RecoveryError('SIGN_OUT');}
 }
 finish(){return this.run(()=>this.finishUpdate());}
 cancel(){return this.run(async()=>{this.actor=null;this.updatedActor=null;checked(await this.port.signOut({scope:'local'}));});}
}
