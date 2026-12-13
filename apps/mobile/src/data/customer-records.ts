import { ItemError } from '../domain/job-items';
import { normalizeRecordRequest, type RecordRequest } from '../domain/customer-records';
import { decodeCustomer,decodeVehicle,type WorkshopReadPort } from './workshop-read';
export class CustomerRecords {
  constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
  async write(actorId:string,request:RecordRequest) {
    const r=normalizeRecordRequest(request);
    if (await this.actor()!==actorId) throw new ItemError('ACCESS_DENIED');
    if (!this.port.rpc) throw new ItemError('SETUP_REQUIRED');
    const response=await this.port.rpc(r.kind==='vehicle'&&'serial_number' in r.fields?'edit_asset_record':'edit_customer_record',r);
    if (await this.actor()!==actorId) throw new ItemError('SESSION_CHANGED');
    if(response.error){const e=response.error;throw new ItemError(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}
    const w=response.data as {ok?:boolean;replayed?:boolean;data?:{entry?:Record<string,unknown>;changed?:boolean;kind?:string}};
    const d=w?.data;
    if(w?.ok!==true||typeof w.replayed!=='boolean'||typeof d?.changed!=='boolean'||d.kind!==r.kind||!d.entry)throw new ItemError('INVALID_DATA');
    const entry=r.kind==='customer'?decodeCustomer(d.entry,r.business_id):decodeVehicle(d.entry,r.business_id);
    if(entry.id!==r.record_id||entry.version!==r.expected_version+(d.changed?1:0)||Object.entries(r.fields).some(([k,v])=>d.entry![k]!==v))throw new ItemError('INVALID_DATA');
    return entry;
  }
}
