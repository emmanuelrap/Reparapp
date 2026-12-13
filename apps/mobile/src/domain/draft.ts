import {isAssetKind} from './repair-sectors';
import { requestedServicesFromFields, validServiceDraft, type RequestedServiceFields } from './reception-services';
import { normalizeRequest } from './request';
import { DomainError, type DemoSession, type ReceiveRequest } from './types';
import { SerialQueue, type KeyValueStorage } from '../data/storage';

export type FormFields = {
  assetKind?: import('./repair-sectors').AssetKind; serialNumber?: string;
  customerMode: 'new' | 'existing'; customerId: string; name: string; phone: string;
  address: string; customerNote: string; vehicleMode: 'new' | 'existing';
  vehicleId: string; description: string; brand: string; model: string; plate: string;
  intakeReason: string; jobNote: string; requestedServices?: RequestedServiceFields[];
};
export type Draft = { schema_version: 1; actor_id: string; business_id: string;
  operation_key: string; fields: FormFields; pending_request: ReceiveRequest | null };
export const emptyFields = (): FormFields => ({
  customerMode: 'new', customerId: '', name: '', phone: '', address: '', customerNote: '',
  vehicleMode: 'new', vehicleId: '', description: '', brand: '', model: '', plate: '',
  intakeReason: '', jobNote: '',
});
export function requestFromDraft(draft: Draft): ReceiveRequest {
  const f = draft.fields;
  return normalizeRequest({ business_id: draft.business_id, operation_key: draft.operation_key,
    customer: f.customerMode === 'existing' ? { mode: 'existing', id: f.customerId } :
      { mode: 'new', name: f.name, phone: f.phone, address: f.address, internal_note: f.customerNote },
    vehicle: f.vehicleMode === 'existing' ? { mode: 'existing', id: f.vehicleId } :
      { mode: 'new', description: f.description, brand: f.brand, model: f.model, plate: f.plate,
        ...(f.assetKind?{asset_kind:f.assetKind,serial_number:f.serialNumber??''}:{}) },
    intake_reason: f.intakeReason, internal_note: f.jobNote,
    requested_services: requestedServicesFromFields(f.requestedServices ?? []),
  });
}
// Coordinates instances in this runtime only, not independent processes.
const receptionDraftQueue = new SerialQueue();
export class DraftStore {
  private queue = receptionDraftQueue;
  constructor(private storage: KeyValueStorage, private namespace: 'demo' | 'supabase' = 'demo') {}
  private key(session: DemoSession) {
    if (!session.actor_id) throw new DomainError('AUTH_REQUIRED');
    return 'work-tracking:' + this.namespace + ':draft:v1:' + session.business_id + ':' + session.actor_id;
  }
  private decode(session:DemoSession,raw:string):Draft {
    const draft=JSON.parse(raw) as Draft;
    if (!draft || draft.schema_version !== 1 || draft.actor_id !== session.actor_id ||
      draft.business_id !== session.business_id || !draft.fields || !Object.hasOwn(draft,'pending_request') ||
      !/^[0-9a-f-]{36}$/i.test(draft.operation_key)) throw Error();
    for (const key of Object.keys(emptyFields()) as (keyof FormFields)[]) {
      if (typeof draft.fields[key] !== 'string') throw Error();
    }
    if(draft.fields.assetKind!==undefined&&!isAssetKind(draft.fields.assetKind)||draft.fields.serialNumber!==undefined&&typeof draft.fields.serialNumber!=='string')throw Error();
    if (draft.fields.requestedServices !== undefined && !validServiceDraft(draft.fields.requestedServices)) throw Error();
    if (!['new', 'existing'].includes(draft.fields.customerMode) || !['new', 'existing'].includes(draft.fields.vehicleMode)) throw Error();
    if (draft.pending_request !== null) {
      draft.pending_request = normalizeRequest(draft.pending_request);
      if (draft.pending_request.business_id !== session.business_id || draft.pending_request.operation_key !== draft.operation_key) throw Error();
    }
    return draft;
  }
  async read(session: DemoSession): Promise<Draft | null> {
    return this.queue.run(async () => {
      try {
        const raw = await this.storage.getItem(this.key(session));
        return raw===null?null:this.decode(session,raw);
      } catch { throw new DomainError('STORAGE_ERROR'); }
    });
  }
  write(session: DemoSession, draft: Draft): Promise<void> {
    // Serialize eagerly so later UI edits cannot change an enqueued intent.
    const serialized = JSON.stringify(draft);
    return this.queue.run(async () => {
      try {
        this.decode(session,serialized);
        const key=this.key(session),oldRaw=await this.storage.getItem(key);
        if(oldRaw!==null){const old=this.decode(session,oldRaw);if(old.pending_request&&JSON.stringify(old)!==serialized)throw new DomainError('DRAFT_CONFLICT');}
        await this.storage.setItem(key, serialized);
      }
      catch (e) { if(e instanceof DomainError&&e.code==='DRAFT_CONFLICT')throw e;throw new DomainError('STORAGE_ERROR'); }
    });
  }
  // Compare and replace is atomic only against this runtime's queue.
  replaceIfUnchanged(session:DemoSession,expected:Draft|null,next:Draft):Promise<boolean>{
    const serialized=JSON.stringify(next),base=JSON.stringify(expected);
    return this.queue.run(async()=>{try{this.decode(session,serialized);const key=this.key(session),raw=await this.storage.getItem(key),old=raw===null?null:this.decode(session,raw);if(JSON.stringify(old)===serialized)return true;if(JSON.stringify(old)!==base||old?.pending_request) return false;await this.storage.setItem(key,serialized);return true;}catch{throw new DomainError('STORAGE_ERROR');}});
  }
  clear(session: DemoSession, expected: Draft): Promise<boolean> {
    return this.queue.run(async () => {
      try { const key=this.key(session),raw=await this.storage.getItem(key);if(raw===null)return !expected.pending_request;const old=this.decode(session,raw);if(JSON.stringify(old)!==JSON.stringify(expected))return false;await this.storage.removeItem(key);return true; }
      catch { throw new DomainError('STORAGE_ERROR'); }
    });
  }
  releasePending(session:DemoSession,operationKey:string):Promise<Draft|null>{
    return this.queue.run(async()=>{try{const key=this.key(session),raw=await this.storage.getItem(key);if(raw===null)return null;const old=this.decode(session,raw);if(old.pending_request?.operation_key!==operationKey)return null;const next={...old,pending_request:null};await this.storage.setItem(key,JSON.stringify(next));return next;}catch{throw new DomainError('STORAGE_ERROR');}});
  }
}

// A form owns a base separately from other forms sharing the store.
export class ReceptionDraftSession {
  private base:Draft|null=null;private uncertain:Draft|undefined;private ready=false;private identity='';private queue=new SerialQueue();
  constructor(private store:DraftStore){}
  private key(s:DemoSession){return JSON.stringify([s.actor_id,s.business_id]);}
  async initialize(s:DemoSession){this.ready=false;const value=await this.store.read(s);this.base=value;this.uncertain=undefined;this.identity=this.key(s);this.ready=true;return value;}
  write(s:DemoSession,d:Draft){const snapshot=JSON.parse(JSON.stringify(d)) as Draft;return this.queue.run(async()=>{
    if(!this.ready||this.identity!==this.key(s))throw new DomainError('STORAGE_ERROR');
    if(this.uncertain){const actual=await this.store.read(s);if(JSON.stringify(actual)===JSON.stringify(this.uncertain))this.base=this.uncertain;this.uncertain=undefined;}
    let ok:boolean;try{ok=await this.store.replaceIfUnchanged(s,this.base,snapshot);}catch(e){this.uncertain=snapshot;throw e;}
    if(!ok)throw new DomainError('DRAFT_CONFLICT');this.base=snapshot;
  });}
  clear(s:DemoSession,d:Draft){return this.queue.run(async()=>{if(!this.ready||this.identity!==this.key(s))throw new DomainError('STORAGE_ERROR');const ok=await this.store.clear(s,d);if(ok)this.base=null;return ok;});}
  releasePending(s:DemoSession,key:string){return this.queue.run(async()=>{if(!this.ready||this.identity!==this.key(s))throw new DomainError('STORAGE_ERROR');const next=await this.store.releasePending(s,key);if(next)this.base=next;return next;});}
}
