// A retry owns focus only after its read settles, never during the initial render.
export class RetryFocus {
 private origin:Element|null|undefined;
 private originalError='';
 private started=false;
 arm(origin:Element|null,error:string){this.origin=origin;this.originalError=error;this.started=false;}
 cancel(){this.origin=undefined;this.started=false;}
 settle(loading:boolean,error:string){
  if(this.origin===undefined)return undefined;
  if(loading){this.started=true;return undefined;}
  if(!this.started&&error===this.originalError)return undefined;
  const result={origin:this.origin,failed:!!error};this.cancel();return result;
 }
}
