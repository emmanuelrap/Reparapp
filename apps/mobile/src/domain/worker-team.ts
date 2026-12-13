import {ItemError,itemUuid} from './job-items';
export type TeamScope={actorId:string;businessId:string};
export type TeamMember={id:string;business_id:string;user_id:string;name:string;username:string|null;role:'owner'|'operator';is_active:boolean;version:number};
export type WorkerInvite={id:string;business_id:string;email:string;state:'pending'|'accepted'|'revoked';version:number;created_at:string;expires_at:string;accepted_by:string|null;accepted_at:string|null;revoked_at:string|null};
export type WorkerTeam={business_id:string;members:TeamMember[];invites:WorkerInvite[]};
export type TeamRequest={business_id:string;operation_key:string}&({action:'invite';email:string;token:string}|{action:'revoke_invite';invite_id:string;expected_version:number}|{action:'deactivate';member_id:string;expected_version:number});
export type TeamResult={kind:'invite';entry:WorkerInvite}|{kind:'member';entry:TeamMember};
export const inviteToken=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export const teamEmail=(v:unknown):v is string=>typeof v==='string'&&v===v.trim().toLowerCase()&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const version=(v:unknown,max=2147483647):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=max;
const at=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
export function normalizeTeamRequest(input:unknown):TeamRequest{
 const r=input as TeamRequest;const fields=r?.action==='invite'?['email','token']:r?.action==='revoke_invite'?['invite_id','expected_version']:r?.action==='deactivate'?['member_id','expected_version']:[];
 if(!fields.length||!exact(r,['business_id','operation_key','action',...fields])||!itemUuid(r.business_id)||!itemUuid(r.operation_key))throw new ItemError('VALIDATION_ERROR');
 if(r.action==='invite'){if(!teamEmail(r.email))throw new ItemError('VALIDATION_ERROR','email');if(!inviteToken(r.token))throw new ItemError('VALIDATION_ERROR');}
 else if(!version(r.expected_version,2147483646)||!itemUuid(r.action==='deactivate'?r.member_id:r.invite_id))throw new ItemError('VALIDATION_ERROR');
 return {...r};
}
export function decodeTeamMember(input:unknown,biz:string):TeamMember{
 const r=input as TeamMember;
 if(!exact(r,['id','business_id','user_id','name','username','role','is_active','version'])||![r.id,r.business_id,r.user_id].every(itemUuid)||r.business_id!==biz||typeof r.name!=='string'||!r.name.trim()||Array.from(r.name).length>200||r.username!==null&&(typeof r.username!=='string'||!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(r.username))||!['owner','operator'].includes(r.role)||typeof r.is_active!=='boolean'||!version(r.version))throw new ItemError('INVALID_DATA');return {...r};
}
export function decodeWorkerInvite(input:unknown,biz:string):WorkerInvite{
 const r=input as WorkerInvite;
 if(!exact(r,['id','business_id','email','state','version','created_at','expires_at','accepted_by','accepted_at','revoked_at'])||![r.id,r.business_id].every(itemUuid)||r.business_id!==biz||!teamEmail(r.email)||!['pending','accepted','revoked'].includes(r.state)||!version(r.version)||!at(r.created_at)||!at(r.expires_at)||Date.parse(r.expires_at)<=Date.parse(r.created_at)||(r.accepted_by===null?r.accepted_at!==null:!itemUuid(r.accepted_by)||!at(r.accepted_at))||(r.revoked_at!==null&&!at(r.revoked_at))||r.state==='pending'&&(r.accepted_by!==null||r.revoked_at!==null)||r.state==='accepted'&&(r.accepted_by===null||r.revoked_at!==null)||r.state==='revoked'&&r.revoked_at===null)throw new ItemError('INVALID_DATA');return {...r};
}
export function decodeWorkerTeam(input:unknown,biz:string):WorkerTeam{
 const r=input as WorkerTeam;if(!exact(r,['business_id','members','invites'])||r.business_id!==biz||!Array.isArray(r.members)||!Array.isArray(r.invites))throw new ItemError('INVALID_DATA');
 const members=r.members.map(m=>decodeTeamMember(m,biz)),invites=r.invites.map(i=>decodeWorkerInvite(i,biz));
 if(new Set(members.map(m=>m.id)).size!==members.length||new Set(members.map(m=>m.user_id)).size!==members.length||new Set(invites.map(i=>i.id)).size!==invites.length)throw new ItemError('INVALID_DATA');return {business_id:biz,members,invites};
}
export function inviteBaseUrl(input:string){
 try{const url=new URL(input);const privateHost=url.hostname==='localhost'||url.hostname==='127.0.0.1'||url.hostname==='[::1]'||/^10\.(?:\d+\.){2}\d+$/.test(url.hostname)||/^192\.168\.\d+\.\d+$/.test(url.hostname)||/^172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(url.hostname);
  if(input.length>2048||url.username||url.password||url.search||url.hash||url.protocol!=='https:'&&!(url.protocol==='http:'&&privateHost))throw Error();return url.toString();
 }catch{throw new ItemError('VALIDATION_ERROR','baseUrl');}
}
export function workerInviteUrl(base:string,token:string){if(!inviteToken(token))throw new ItemError('VALIDATION_ERROR');const url=new URL(inviteBaseUrl(base));url.hash='worker-invite='+token;return url.toString();}
export function workerTeamError(e:unknown){
 if(e instanceof ItemError&&e.code==='SESSION_CHANGED')return 'La sesión cambió durante la operación. Conserva la intención y vuelve a entrar con la misma cuenta para comprobarla.';
 if(e instanceof ItemError&&e.code==='WORKER_LIMIT_REACHED')return 'El local ya tiene todos los trabajadores incluidos en su plan. El propietario debe liberar un lugar antes de aceptar.';
 if(e instanceof ItemError&&e.code==='SUBSCRIPTION_EXPIRED')return 'La suscripción del negocio venció. El propietario debe renovarla para activar este acceso. Los datos actuales se conservan.';
 if(e instanceof ItemError&&e.code==='SUBSCRIPTION_REQUIRED')return 'El propietario debe revisar la suscripción antes de activar este acceso.';
 const messages:Record<string,string>={SETUP_REQUIRED:'La gestión del equipo aún no está disponible. Contacta a soporte.',ACCESS_DENIED:'Solo un propietario activo puede administrar el equipo.',EMAIL_UNCONFIRMED:'Confirma el correo de tu cuenta antes de aceptar.',INVITE_EXISTS:'Ya existe una invitación pendiente para ese correo. Revísala o revócala antes de crear otra.',VERSION_CONFLICT:'El acceso cambió. Actualiza el equipo antes de decidir nuevamente.',INVITE_UNAVAILABLE:'La invitación no está disponible para esta cuenta, venció o fue revocada.',INVITE_ALREADY_ACCEPTED:'Esta invitación ya fue aceptada. Actualiza tus accesos.',ALREADY_MEMBER:'La cuenta ya tiene acceso a este taller.',USERNAME_TAKEN:'Ese nombre de usuario no está disponible.',STORAGE_ERROR:'No se pudo conservar o recuperar tu captura. Reintenta sin borrar datos.',VALIDATION_ERROR:'Revisa el correo y los datos de la invitación.',IDEMPOTENCY_CONFLICT:'La intención guardada no coincide. Conserva la captura y revisa antes de crear otra.',LIMIT_REACHED:'Se alcanzó el límite operativo de invitaciones conservadas. No se eliminará historial automáticamente.',USE_MEMBER_DEACTIVATION:'La invitación ya fue aceptada. Retira el acceso desde la ficha del integrante.'};
 return e instanceof ItemError&&messages[e.code]||'No se confirmó el cambio. Conserva la intención y reintenta los mismos datos.';
}
export function workerInvitationError(e:unknown){
 if(e instanceof ItemError&&e.code==='ACCESS_DENIED')return 'No se pudo comprobar tu acceso a la invitación. Revisa tu sesión y vuelve a intentarlo.';
 return workerTeamError(e);
}
export function workerInvitationReadError(e:unknown){
 if(e instanceof ItemError&&['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR','INVITE_UNAVAILABLE','EMAIL_UNCONFIRMED'].includes(e.code))return workerInvitationError(e);
 return 'No se pudo consultar la invitación. Vuelve a intentarlo para obtener información vigente.';
}
export function workerTeamReadError(e:unknown){
 if(e instanceof ItemError&&['ACCESS_DENIED','SETUP_REQUIRED','STORAGE_ERROR'].includes(e.code))return workerTeamError(e);
 return 'No se pudo consultar el equipo. Vuelve a consultar para obtener información vigente.';
}
