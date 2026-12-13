import { normalizeServiceEdit, type ServiceEditRequest } from '../domain/service-edit';
import { normalizeMaterialEdit, materialSnapshot, materialSnapshotKeys, type MaterialEditRequest } from '../domain/material-edit';
import { ItemError, itemUuid, normalizeItem, type ItemRequest } from '../domain/job-items';
import type { ItemScope } from './job-item-drafts';
export interface JobItemPort {
  actor(): Promise<string | null>;
  edit?(request: ServiceEditRequest): Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  editMaterial?(request: MaterialEditRequest): Promise<{ data: unknown; error: { code?: string; message?: string; details?: string | null } | null }>;
  add(request: ItemRequest): Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
}
export class SupabaseJobItems {
  constructor(private port: JobItemPort) {}
  async editMaterial(scope:ItemScope,input:unknown) {
    const r=normalizeMaterialEdit(input);
    if(r.business_id!==scope.businessId||r.job_id!==scope.jobId)throw new ItemError('ACCESS_DENIED');
    try {
      if(await this.port.actor()!==scope.actorId)throw new ItemError('AUTH_REQUIRED');
      if(!this.port.editMaterial)throw new ItemError('SETUP_REQUIRED');
      const {data,error}=await this.port.editMaterial(r);
      const actorAfter=await this.port.actor();if(actorAfter!==scope.actorId)throw new ItemError(actorAfter?'SESSION_CHANGED':'AUTH_REQUIRED');
      if(error){
        const known=['AUTH_REQUIRED','ACCESS_DENIED','VALIDATION_ERROR','REFERENCE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','JOB_CLOSED','LIMIT_REACHED','VERSION_CONFLICT'];
        const code=error.code==='P0001'&&known.includes(error.message??'')?error.message!:
          ['42501','42883'].includes(error.code??'')||error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR';
        const field=code==='VALIDATION_ERROR'&&materialSnapshotKeys.some(k=>k===error.details)?error.details!:undefined;
        throw new ItemError(code,field);
      }
      const result=data as {ok?:boolean;replayed?:boolean;data?:{item_id?:string;job_id?:string;job_version?:number;item_version?:number;material_status?:string;changed?:boolean;snapshot?:Record<string,unknown>}}|null;
      const v=result?.data, expected=materialSnapshot(r);
      if(result?.ok!==true||typeof result.replayed!=='boolean'||v?.item_id!==r.item_id||v.job_id!==scope.jobId||!Number.isSafeInteger(v.job_version)||v.job_version!<1
        ||typeof v.changed!=='boolean'||v.item_version!==r.expected_item_version+(v.changed?1:0)||v.material_status!==r.material_status
        ||!v.snapshot||Array.isArray(v.snapshot)||Object.keys(v.snapshot).length!==materialSnapshotKeys.length
        ||materialSnapshotKeys.some(k=>v.snapshot![k]!==expected[k]))throw new ItemError('INVALID_DATA');
      return v;
    }catch(e){throw e instanceof ItemError?e:new ItemError('REMOTE_ERROR');}
  }
  async edit(scope: ItemScope,input: unknown) {
    const r=normalizeServiceEdit(input);if(r.business_id!==scope.businessId||r.job_id!==scope.jobId)throw new ItemError('ACCESS_DENIED');
    try {
      if(await this.port.actor()!==scope.actorId)throw new ItemError('AUTH_REQUIRED');
      if(!this.port.edit)throw new ItemError('SETUP_REQUIRED');
      const {data,error}=await this.port.edit(r);
      const actorAfter=await this.port.actor();if(actorAfter!==scope.actorId)throw new ItemError(actorAfter?'SESSION_CHANGED':'AUTH_REQUIRED');
      if(error){const known=['AUTH_REQUIRED','ACCESS_DENIED','VALIDATION_ERROR','REFERENCE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','JOB_CLOSED','LIMIT_REACHED','VERSION_CONFLICT','INVALID_TRANSITION'];throw new ItemError(error.code==='P0001'&&known.includes(error.message??'')?error.message!:['42501','42883'].includes(error.code??'')||error.code?.startsWith('PGRST2')?'SETUP_REQUIRED':'REMOTE_ERROR');}
      const result=data as {ok?:boolean;replayed?:boolean;data?:{item_id?:string;job_id?:string;job_version?:number;item_version?:number;service_status?:string;changed?:boolean}}|null;
      const v=result?.data;
      if(result?.ok!==true||typeof result.replayed!=='boolean'||v?.item_id!==r.item_id||v.job_id!==scope.jobId||!Number.isSafeInteger(v.job_version)||v.job_version!<1||typeof v.changed!=='boolean'||v.item_version!==r.expected_item_version+(v.changed?1:0)||v.service_status!==r.service_status)throw new ItemError('INVALID_DATA');
      if ('service_template_id' in r && (v as typeof v & {service_template_id?: unknown}).service_template_id !== r.service_template_id) throw new ItemError('INVALID_DATA');
      return v;
    }catch(e){throw e instanceof ItemError?e:new ItemError('REMOTE_ERROR');}
  }
  async add(scope: ItemScope, input: unknown) {
    const r = normalizeItem(input);
    if (r.business_id !== scope.businessId || r.job_id !== scope.jobId) throw new ItemError('ACCESS_DENIED');
    try {
      if (await this.port.actor() !== scope.actorId) throw new ItemError('AUTH_REQUIRED');
      const { data, error } = await this.port.add(r);
      const actorAfter=await this.port.actor();if(actorAfter!==scope.actorId)throw new ItemError(actorAfter?'SESSION_CHANGED':'AUTH_REQUIRED');
      if (error) {
        const known = ['AUTH_REQUIRED','ACCESS_DENIED','VALIDATION_ERROR','REFERENCE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','JOB_CLOSED','LIMIT_REACHED'];
        throw new ItemError(error.code === 'P0001' && known.includes(error.message ?? '') ? error.message! : error.code === '42501' || error.code?.startsWith('PGRST2') ? 'SETUP_REQUIRED' : 'REMOTE_ERROR');
      }
      const result = data as { ok?: boolean; replayed?: boolean; data?: { item_id?: string; job_id?: string; job_version?: number } } | null;
      if (result?.ok !== true || typeof result.replayed !== 'boolean' || !itemUuid(result.data?.item_id) || result.data?.job_id !== scope.jobId || !Number.isSafeInteger(result.data.job_version) || result.data.job_version! < 2)
        throw new ItemError('INVALID_DATA');
      return result.data;
    } catch (e) { throw e instanceof ItemError ? e : new ItemError('REMOTE_ERROR'); }
  }
}
