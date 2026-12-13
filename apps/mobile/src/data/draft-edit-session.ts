import {SerialQueue} from './storage';
import {ItemError} from '../domain/job-items';
type Scoped={actorId:string;businessId:string;jobId?:string;kind?:string};
type Store<S,D>={read(s:S):Promise<D|null>;writeIfUnchanged(s:S,base:D|null,next:D):Promise<boolean>;clear(s:S,op?:string):Promise<boolean>;releasePending(s:S,op:string):Promise<D|null>;discardIfUnchanged(s:S,d:D):Promise<boolean>;replaceIfUnchanged(s:S,old:D,next:D):Promise<boolean>};
// A screen owns its confirmed base; this queue and store CAS are runtime-local.
export class DraftEditSession<S extends Scoped,D>{
 private base:D|null=null;private uncertain:D|undefined;private ready=false;private identity='';private generation=0;private queue=new SerialQueue();
 constructor(private store:Store<S,D>){}
 private key(s:S){return JSON.stringify([s.actorId,s.businessId,s.jobId??null,s.kind??null]);}
 private check(s:S){if(!this.ready||this.identity!==this.key(s))throw new ItemError('STORAGE_ERROR');}
 private checkGeneration(generation:number){if(generation!==this.generation)throw new ItemError('OPERATION_PENDING');}
 async initialize(s:S){const generation=++this.generation,identity=this.key(s);this.ready=false;const d=await this.store.read(s);this.checkGeneration(generation);this.base=d;this.uncertain=undefined;this.identity=identity;this.ready=true;return d;}
 read(s:S){return this.initialize(s);}
 write(s:S,d:D){const snapshot=JSON.parse(JSON.stringify(d)) as D,generation=this.generation;return this.queue.run(async()=>{this.checkGeneration(generation);this.check(s);if(this.uncertain){const actual=await this.store.read(s);this.checkGeneration(generation);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}let ok:boolean;try{ok=await this.store.writeIfUnchanged(s,this.base,snapshot);}catch(e){if(generation===this.generation)this.uncertain=snapshot;throw e;}this.checkGeneration(generation);if(!ok)throw new ItemError('OPERATION_PENDING');this.base=snapshot;});}
 clear(s:S,op?:string){const generation=this.generation;return this.queue.run(async()=>{this.checkGeneration(generation);this.check(s);const ok=await this.store.clear(s,op);this.checkGeneration(generation);if(ok)this.base=null;return ok;});}
 releasePending(s:S,op:string){const generation=this.generation;return this.queue.run(async()=>{this.checkGeneration(generation);this.check(s);const d=await this.store.releasePending(s,op);this.checkGeneration(generation);if(d)this.base=d;return d;});}
 discardIfUnchanged(s:S,d:D){const generation=this.generation;let snapshot:D;try{snapshot=JSON.parse(JSON.stringify(d)) as D;}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{this.checkGeneration(generation);this.check(s);const ok=await this.store.discardIfUnchanged(s,snapshot);this.checkGeneration(generation);if(ok)this.base=null;return ok;});}
 replaceIfUnchanged(s:S,old:D,next:D){const generation=this.generation;let previous:D,snapshot:D;try{previous=JSON.parse(JSON.stringify(old)) as D;snapshot=JSON.parse(JSON.stringify(next)) as D;}catch{return Promise.reject(new ItemError('STORAGE_ERROR'));}return this.queue.run(async()=>{this.checkGeneration(generation);this.check(s);const ok=await this.store.replaceIfUnchanged(s,previous,snapshot);this.checkGeneration(generation);if(ok)this.base=snapshot;return ok;});}
}
