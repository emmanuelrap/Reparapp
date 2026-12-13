import {ItemError} from '../domain/job-items';import {teamEmail} from '../domain/worker-team';
import {validAccountPassword} from '../domain/account-password';
type ConfirmationOptions={emailRedirectTo:string};
export function webConfirmationRedirect(origin:string|undefined){
 if(!origin)return undefined;
 try{const url=new URL(origin);return url.protocol==='https:'&&url.origin===origin?url.origin+'/':undefined;}catch{return undefined;}
}
export interface SignupPort {signUp(input:{email:string;password:string;options?:ConfirmationOptions}):Promise<{data:unknown;error:{code?:string;status?:number}|null}>;resend?(input:{type:'signup';email:string;options?:ConfirmationOptions}):Promise<{error:{code?:string;status?:number}|null}>;}
export function validateSignup(email:string,password:string){
 email=email.trim().toLowerCase();if(!teamEmail(email))throw new ItemError('VALIDATION_ERROR','email');if(!validAccountPassword(password))throw new ItemError('VALIDATION_ERROR','password');
 return {email,password};
}
export class WorkerSignup{
 constructor(private port:SignupPort,private confirmationRedirect?:string){}
 private options(){return this.confirmationRedirect?{options:{emailRedirectTo:this.confirmationRedirect}}:{};}
 async resend(email:string){email=email.trim().toLowerCase();if(!teamEmail(email))throw new ItemError('VALIDATION_ERROR','email');if(!this.port.resend)throw new ItemError('SETUP_REQUIRED');const r=await this.port.resend({type:'signup',email,...this.options()});if(r.error)throw new ItemError(r.error.status===429?'RATE_LIMIT':'SIGNUP_UNCONFIRMED');return 'check_email_or_sign_in' as const;}
 async submit(email:string,password:string){
  const result=await this.port.signUp({...validateSignup(email,password),...this.options()});
  if(result.error){const e=result.error;throw new ItemError(e.status===429?'RATE_LIMIT':e.code==='weak_password'?'VALIDATION_ERROR':'SIGNUP_UNCONFIRMED',e.code==='weak_password'?'password':undefined);}
  // Duplicate-account responses can be obfuscated. A successful signup response is not workshop access.
  return 'check_email_or_sign_in' as const;
 }
}
