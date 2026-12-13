import {ItemError,itemUuid} from '../domain/job-items';
import {decodeWorkerTeam,decodeTeamMember,decodeWorkerInvite,normalizeTeamRequest,inviteToken,type TeamRequest,type TeamResult,type TeamScope} from '../domain/worker-team';
import type {WorkshopReadPort} from './workshop-read';
export class WorkerTeamService{
 constructor(private port:WorkshopReadPort,private actor:()=>Promise<string|null>){}
 private async call(actorId:string,name:string,request:Record<string,unknown>,signal?:AbortSignal){
  if(!itemUuid(actorId)||await this.actor()!==actorId)throw new ItemError('ACCESS_DENIED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(!this.port.rpc)throw new ItemError('SETUP_REQUIRED');
  let result:Awaited<ReturnType<NonNullable<WorkshopReadPort['rpc']>>>;
  try{result=await this.port.rpc(name,request,signal);}catch{throw new ItemError('REMOTE_ERROR');}
  if(signal?.aborted)throw new ItemError('REMOTE_ERROR');if(await this.actor()!==actorId)throw new ItemError('SESSION_CHANGED');if(signal?.aborted)throw new ItemError('REMOTE_ERROR');
  if(result.error){const e=result.error;throw new ItemError(e.code==='42501'||e.code==='42883'||e.code?.startsWith('PGRST2')?'SETUP_REQUIRED':e.code==='P0001'?e.message??'REMOTE_ERROR':'REMOTE_ERROR');}return result.data;
 }
 async read(scope:TeamScope,signal?:AbortSignal){if(!itemUuid(scope.businessId))throw new ItemError('VALIDATION_ERROR');return decodeWorkerTeam(await this.call(scope.actorId,'read_worker_team',{business_id:scope.businessId},signal),scope.businessId);}
 async write(scope:TeamScope,input:TeamRequest):Promise<TeamResult>{
  const request=normalizeTeamRequest(input);if(request.business_id!==scope.businessId)throw new ItemError('ACCESS_DENIED');
  const r=await this.call(scope.actorId,'write_worker_team',request) as {ok:boolean;replayed:boolean;data:TeamResult};if(r?.ok!==true||typeof r.replayed!=='boolean'||!r.data||Object.keys(r.data).length!==2)throw new ItemError('INVALID_DATA');
  if(request.action==='deactivate'){
   if(r.data.kind!=='member')throw new ItemError('INVALID_DATA');const entry=decodeTeamMember(r.data.entry,scope.businessId);
   if(entry.id!==request.member_id||entry.role!=='operator'||entry.user_id===scope.actorId||entry.is_active||entry.version<request.expected_version||entry.version>request.expected_version+1)throw new ItemError('INVALID_DATA');return {kind:'member',entry};
  }
  if(r.data.kind!=='invite')throw new ItemError('INVALID_DATA');const entry=decodeWorkerInvite(r.data.entry,scope.businessId);
  if(request.action==='invite'?(entry.email!==request.email||entry.state!=='pending'||entry.version!==1):(entry.id!==request.invite_id||entry.state!=='revoked'||entry.version<request.expected_version||entry.version>request.expected_version+1))throw new ItemError('INVALID_DATA');return {kind:'invite',entry};
 }
 async inspect(actorId:string,token:string,signal?:AbortSignal){
  if(!inviteToken(token))throw new ItemError('VALIDATION_ERROR');const r=await this.call(actorId,'inspect_worker_invite',{token},signal) as {invite:unknown;workshop_name:string};
  const biz=(r?.invite as {business_id?:unknown})?.business_id;if(!itemUuid(biz)||typeof r.workshop_name!=='string'||!r.workshop_name.trim()||Array.from(r.workshop_name).length>200||Object.keys(r).length!==2)throw new ItemError('INVALID_DATA');return {invite:decodeWorkerInvite(r.invite,biz),workshop_name:r.workshop_name};
 }
 async accept(actorId:string,input:{token:string;operation_key:string;name:string;username:string|null},expected:{inviteId:string;businessId:string}){
  if(!expected||!itemUuid(expected.inviteId)||!itemUuid(expected.businessId))throw new ItemError('VALIDATION_ERROR');
  if(!input||Object.keys(input).length!==4||!inviteToken(input.token)||!itemUuid(input.operation_key)||typeof input.name!=='string'||!input.name.trim()||input.name!==input.name.trim()||Array.from(input.name).length>200||input.username!==null&&(typeof input.username!=='string'||!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(input.username)))throw new ItemError('VALIDATION_ERROR');
  const r=await this.call(actorId,'accept_worker_invite',input) as {ok:boolean;replayed:boolean;data:{kind:string;invite:unknown;member:unknown}};
  const biz=(r?.data?.invite as {business_id?:unknown})?.business_id;if(r?.ok!==true||typeof r.replayed!=='boolean'||r.data?.kind!=='acceptance'||Object.keys(r.data).length!==3||!itemUuid(biz))throw new ItemError('INVALID_DATA');
  const invite=decodeWorkerInvite(r.data.invite,biz),member=decodeTeamMember(r.data.member,biz);if(invite.id!==expected.inviteId||biz!==expected.businessId||invite.state!=='accepted'||invite.accepted_by!==actorId||member.user_id!==actorId||member.role!=='operator'||!member.is_active)throw new ItemError('INVALID_DATA');return {invite,member};
 }
}
