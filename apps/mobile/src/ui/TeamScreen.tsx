import {WorkMasthead} from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {UnsavedCopyNavigationGuard} from './UnsavedCopyNavigationGuard';
import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import type {BusinessLocations} from '../data/business-locations';import {TeamCapacityPanel} from './BusinessLocationsScreen';
import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {TeamDraftSession} from '../data/team-drafts';
import {longTextWrap} from './text-wrap';
import {inviteLinkLifetimeCopy} from './draft-storage-copy';import {Platform,Share,View} from 'react-native';
import { List, Portal, Text } from 'react-native-paper';import {getRandomBytesAsync,randomUUID} from 'expo-crypto';
import { StateLabel } from './secondary-feedback';
import { FieldInput, RecordRow } from './forms';
import { SectionHeading } from './workspace';
import { useRouteHeading } from './useRouteHeading';
import {useFocusEffect} from '@react-navigation/native';
import {focusAttentionFeedback} from './attention-feedback';
import type {WorkerTeamService} from '../data/worker-team';import type {TeamDrafts,TeamDraft} from '../data/team-drafts';
import {inviteBaseUrl,workerInviteUrl,workerTeamError,workerTeamReadError,type TeamRequest,type TeamScope} from '../domain/worker-team';import {ItemError} from '../domain/job-items';
import {ActionButton,DataState,workshopDate} from './components';import {Page,Section,styles} from './shared';import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
const defaultBase=()=>Platform.OS==='web'&&globalThis.location?globalThis.location.origin+globalThis.location.pathname:'';
export function TeamScreen({capacity,service,drafts,scope,role,timezone}:{capacity?:BusinessLocations;service:WorkerTeamService;drafts:TeamDrafts;scope:TeamScope;role:'owner'|'operator';timezone:string}){
 const headingId=useRouteHeading();const editorDrafts=useMemo(()=>new TeamDraftSession(drafts),[drafts]);const copyScope=JSON.stringify([scope.actorId,scope.businessId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;email:string;baseUrl:string}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const copyActiveRef=useRef(copyActive);copyActiveRef.current=copyActive;
 const load=useCallback((signal:AbortSignal)=>{if(role!=='owner')throw new ItemError('ACCESS_DENIED');return service.read(scope,signal);},[service,scope.actorId,scope.businessId,role]);
 const r=useRemoteResource(load,false,workerTeamReadError);useRefreshOnFocus(r.retry);
 const readState=useRef({loading:r.loading,error:r.error,data:r.data});readState.current={loading:r.loading,error:r.error,data:r.data};
 const [draft,setDraft]=useState<TeamDraft|null>(null),[hydrate,setHydrate]=useState(0),[error,setError]=useState(''),[field,setField]=useState(''),[busy,setBusy]=useState(false),[shareMessage,setShareMessage]=useState('');
 const confirmRead=useRef<typeof r.data>(undefined),confirmLabel=useRef('');
 const [confirm,setConfirm]=useState<TeamRequest|null>(null),[release,setRelease]=useState(false),[generating,setGenerating]=useState(false);const lock=useRef(false),generationLock=useRef(false),alive=useRef(true);
 const [inviteOpen,setInviteOpen]=useState(false),[unconfirmedEdit,setUnconfirmedEdit]=useState(false);
 const errorId=useId(),createOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false),handledCreate=useRef(0),[createSettled,setCreateSettled]=useState(0);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;createOrigin.current=undefined;};},[]));
 useEffect(()=>{if(createSettled===handledCreate.current)return;handledCreate.current=createSettled;const origin=createOrigin.current;createOrigin.current=undefined;if(Platform.OS==='web'&&routeActive.current&&origin!==undefined&&(error||!field))focusAttentionFeedback(document.getElementById(error?errorId:headingId),origin,document);},[createSettled,error,field,errorId,headingId]);
 const latestDraft=useRef(draft);latestDraft.current=draft;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let active=true;setDraft(null);void editorDrafts.initialize(scope).then(d=>{if(active){setDraft({...d,baseUrl:d.baseUrl||defaultBase()});setInviteOpen(!!d.email||!!d.pending);setError('');}}).catch(e=>{if(active)setError(workerTeamError(e));});return()=>{active=false;};},[editorDrafts,scope.actorId,scope.businessId,hydrate]);
 useEffect(()=>{if(!draft||busy||copyActive)return;let active=true;void editorDrafts.write(scope,draft).then(()=>{if(active&&latestDraft.current===draft)setUnconfirmedEdit(false);}).catch(e=>{if(active){if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,email:draft.email,baseUrl:draft.baseUrl});setDraft(null);setError('El borrador cambió en otra pantalla. Conservamos la otro borrador; vuelve a consultar.');}else setError(workerTeamError(e));}});return()=>{active=false;};},[draft,editorDrafts,scope.actorId,scope.businessId,busy,copyActive]);
 const frozen=busy||generating||!!draft?.pending||copyActive;
 const edit=(key:'email'|'baseUrl',value:string)=>{if(frozen)return;setUnconfirmedEdit(true);setDraft(d=>d?{...d,[key]:value}:d);setField('');setError('');};
 const save=async(request:TeamRequest)=>{
  if(copyActiveRef.current||lock.current||!draft||role!=='owner'||(!draft.pending&&(readState.current.loading||!!readState.current.error)))return;const startingRead=readState.current.data;lock.current=true;setBusy(true);setError('');setConfirm(null);let prepared=false,preparationFailed=false,responseReceived=false,dispatchStarted=false,preventedByRead=false;
  try{
   const next={...draft,email:request.action==='invite'?request.email:draft.email,baseUrl:request.action==='invite'?inviteBaseUrl(draft.baseUrl):draft.baseUrl,pending:request};
   await editorDrafts.write(scope,next);prepared=true;if(alive.current)setDraft(next);
   if(!draft.pending&&(readState.current.loading||!!readState.current.error||readState.current.data!==startingRead)){preventedByRead=true;if(alive.current)setError('El equipo se está actualizando, cambió o no se pudo consultar. Esta solicitud no se envió; consulta el equipo y vuelve a intentarlo con los mismos datos.');return;}
   dispatchStarted=true;const result=await service.write(scope,request);responseReceived=true;const confirmed=await editorDrafts.confirm(scope,request.operation_key,result);
   if(alive.current){setDraft(confirmed);r.retry();}
  }catch(e){preparationFailed=!prepared&&e instanceof ItemError&&e.code==='STORAGE_ERROR';if(alive.current&&e instanceof ItemError&&e.code==='OPERATION_PENDING')setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,email:draft.email,baseUrl:draft.baseUrl});if(alive.current){const localField=e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&['email','baseUrl'].includes(e.field??'')?e.field!:'';setError(localField?'':e instanceof ItemError&&e.code==='OPERATION_PENDING'?(responseReceived?'La operación respondió, pero no se pudo confirmar su resultado en este borrador. Actualiza el equipo y revisa el estado actual antes de volver a intentarlo.':'El borrador cambió en otra pantalla. Revisa el estado actual antes de volver a intentarlo.'):responseReceived&&e instanceof ItemError&&e.code==='STORAGE_ERROR'?'La operación respondió, pero no se pudo confirmar el borrador. Conserva el intento y vuelve a comprobarlo.':workerTeamError(e));setField(localField);if(localField)setInviteOpen(true);}}
  finally{try{const stored=await editorDrafts.initialize(scope);if(alive.current){const changed=!prepared&&!draft.pending&&!stored.pending&&JSON.stringify(stored)!==JSON.stringify(draft);if(changed)setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,email:draft.email,baseUrl:draft.baseUrl});setDraft(prepared||draft.pending||stored.pending||changed?stored:draft);if(preparationFailed&&stored.pending&&JSON.stringify(stored.pending)===JSON.stringify(request))setError('');}}catch(e){if(alive.current){if(request.action==='invite')setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,email:draft.email,baseUrl:draft.baseUrl});setDraft(null);setError(preventedByRead?'La solicitud no se envió, pero no se pudo recuperar el borrador. Vuelve a consultar antes de intentar otro cambio.':responseReceived?'La operación respondió, pero no se pudo recuperar el borrador. Vuelve a consultar antes de intentar otro cambio.':dispatchStarted?'No se confirmó el cambio ni se pudo recuperar el borrador. Vuelve a consultar antes de intentar otro cambio.':workerTeamError(e));}}lock.current=false;if(alive.current){setBusy(false);r.retry();}}
 };
 const create=async()=>{
  if(copyActive||lock.current||generationLock.current||!draft||draft.pending||r.loading||!!r.error)return;generationLock.current=true;setGenerating(true);setField('');setError('');
  try{
   const email=draft.email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw new ItemError('VALIDATION_ERROR','email');inviteBaseUrl(draft.baseUrl);
   // Async native CSPRNG has no development Math.random fallback.
   const bytes=await getRandomBytesAsync(32);if(!alive.current)return;
   const token=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
   await save({business_id:scope.businessId,operation_key:randomUUID(),action:'invite',email,token});
  }catch(e){if(alive.current){const localField=e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&['email','baseUrl'].includes(e.field??'')?e.field!:'';setError(localField?'':workerTeamError(e));setField(localField);if(localField)setInviteOpen(true);}}
  finally{generationLock.current=false;if(alive.current)setGenerating(false);}
 };
 const createWithFocus=()=>{if(copyActive||lock.current||generationLock.current||!draft||draft.pending||r.loading||!!r.error)return;if(Platform.OS==='web')createOrigin.current=document.activeElement;void create().finally(()=>{if(alive.current)setCreateSettled(n=>n+1);});};
 const retryWithFocus=()=>{if(copyActiveRef.current||lock.current||!draft?.pending||role!=='owner')return;if(Platform.OS==='web')createOrigin.current=document.activeElement;void save(draft.pending).finally(()=>{if(alive.current)setCreateSettled(n=>n+1);});};
 const currentLink=!r.loading&&!r.error&&draft?.link&&r.data?.invites.find(i=>i.id===draft.link!.id&&i.state==='pending'&&Date.parse(i.expires_at)>Date.now());
 let url='';try{if(currentLink&&draft?.link)url=workerInviteUrl(draft.baseUrl,draft.link.token);}catch{/* Incomplete address remains editable; no link is shared. */}
 const share=async()=>{
  if(!url||busy||frozen)return;setShareMessage('');
  if(!currentLink||Date.parse(currentLink.expires_at)<=Date.now()){setShareMessage('El enlace venció. Actualiza las invitaciones antes de compartir.');r.retry();return;}
  try{
   const message=`Invitación a Trabajos para ${currentLink&&currentLink.email}. Crea tu cuenta o inicia sesión con ese correo y acepta el negocio:\n${url}`;
   if(Platform.OS==='web'){
    if(!globalThis.navigator?.share){setShareMessage('Selecciona el enlace y cópialo manualmente. Este navegador no ofrece compartir.');return;}
    await globalThis.navigator.share({title:'Invitación al negocio',text:message});
   }else await Share.share({title:'Invitación al negocio',message});
   if(alive.current)setShareMessage('Selector de compartir atendido. No confirma envío ni aceptación.');
  }catch(e){if(alive.current)setShareMessage(e instanceof Error&&e.name==='AbortError'?'Compartir cancelado.':'No se confirmó compartir. El enlace sigue disponible para copiarlo.');}
 };
 const releasePending=async()=>{if(copyActive||lock.current||!draft?.pending)return;lock.current=true;setBusy(true);setRelease(false);try{const next=await editorDrafts.release(scope,draft.pending.operation_key);if(alive.current){setDraft(next);setError('');r.retry();}}catch(e){if(alive.current)setError(workerTeamError(e));}finally{try{const stored=await editorDrafts.initialize(scope);if(alive.current)setDraft(stored);}catch(e){if(alive.current){setDraft(null);setError(workerTeamError(e));}}lock.current=false;if(alive.current)setBusy(false);}};
 const confirmationStale=!!confirm&&confirmRead.current!==r.data;
 const confirmationTarget=confirm?confirmLabel.current:undefined;
 if(role!=='owner')return <Page><DataState error="Solo el propietario puede administrar el equipo."/></Page>;
 return <Page><UnsavedCopyNavigationGuard active={copyActive||unconfirmedEdit} focusReturnId={headingId}/><WorkMasthead label="ADMINISTRACIÓN"><SectionHeading title="Equipo del negocio" headingId={headingId} subtitle="Consulta quién puede entrar y trabajar en este local." prominent /></WorkMasthead>
 <Text variant="bodySmall">Cada integrante usa su propia cuenta. Retirar acceso conserva los trabajos y antecedentes.</Text>
 {capacity?<TeamCapacityPanel key={r.data?.members.filter(m=>m.role==='operator'&&m.is_active).length??'loading'} service={capacity} scope={scope}/>:null}
 <AttentionReadState headingId={headingId} loading={r.loading} error={r.error} onRetry={r.retry}/>
 <View nativeID={errorId} accessibilityLabel={error||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={!draft&&!error} error={error} onRetry={!draft?()=>setHydrate(n=>n+1):undefined}/></View>
 {conflictCopy?.scope===copyScope?<Section title="Tu borrador sin guardar"><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{`Correo: ${conflictCopy.email||'Sin correo'}\nDirección: ${conflictCopy.baseUrl||'Sin dirección'}`}</Text><DiscardUnsavedCopyButton onDiscard={()=>{setConflictCopy(null);if(!draft)setUnconfirmedEdit(false);}} focusReturnId={headingId}/></Section>:null}
 {r.data?<Section title="Integrantes">{r.data.members.map(m=><RecordRow key={m.id} title={m.name}>{m.username?<Text variant="bodySmall">Usuario: {m.username}</Text>:null}<View style={styles.row}><StateLabel label={m.role==='owner'?'Propietario':m.is_active?'Operador activo':'Operador sin acceso'} icon="account-outline" />{m.role==='operator'&&m.is_active?<ActionButton icon="account-off-outline" accessibilityLabel={`Retirar acceso de ${m.name}`} disabled={frozen||!draft||r.loading} onPress={()=>{confirmRead.current=r.data;confirmLabel.current=m.name;setConfirm({business_id:scope.businessId,operation_key:randomUUID(),action:'deactivate',member_id:m.id,expected_version:m.version});}}>Retirar acceso</ActionButton>:null}</View>{m.role==='operator'&&!m.is_active?<Text variant="bodySmall">Para reincorporarlo, crea otra invitación a su correo.</Text>:null}</RecordRow>)}</Section>:null}
 {draft?<>
  {draft.pending&&draft.pending.action!=='invite'?<Section title="Cambio de equipo pendiente"><Text>{draft.pending.action==='deactivate'?'Hay un retiro de acceso pendiente de comprobar.':'Hay una revocación de invitación pendiente de comprobar.'} Reintenta la misma solicitud antes de iniciar otra.</Text><PendingTabWarning/><ActionButton mode="contained" loading={busy} disabled={copyActive} onPress={retryWithFocus}>Reintentar cambio pendiente</ActionButton><ActionButton disabled={busy||copyActive} onPress={()=>setRelease(true)}>Revisar y cerrar guardado pendiente</ActionButton></Section>:<Section title="Invitar trabajador"><Accordion title={field&&!inviteOpen?'Crear una invitación · Revisa los datos':'Crear una invitación'} left={p=><List.Icon {...p} icon="account-plus-outline"/>} titleNumberOfLines={0} expanded={inviteOpen||!!draft.pending} onPress={()=>setInviteOpen(v=>!v)}><View style={styles.gap}>
   <FieldInput label="Correo del trabajador" autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={254} value={draft.email} disabled={frozen} message={field==='email'?'Escribe un correo válido.':undefined} onChangeText={v=>edit('email',v)}/>
   <FieldInput label="Dirección web de Trabajos" autoCapitalize="none" keyboardType="url" maxLength={2048} value={draft.baseUrl} disabled={frozen} message={field==='baseUrl'?'Usa la dirección HTTPS publicada de la app, sin query, fragmento ni credenciales.':undefined} helper="Usa la dirección publicada de esta app. Localhost solo funciona en la misma PC; una dirección LAN solo en esa red." onChangeText={v=>edit('baseUrl',v)}/>
   <Text>El enlace vence en siete días y solo sirve para el correo indicado. No se envía automáticamente.</Text>
   {draft.pending?<><Text>Hay un guardado pendiente. Reintenta los mismos datos antes de crear otra.</Text><PendingTabWarning/><ActionButton mode="contained" loading={busy} disabled={copyActive} onPress={retryWithFocus}>Reintentar cambio pendiente</ActionButton><ActionButton disabled={busy||copyActive} onPress={()=>setRelease(true)}>Revisar y cerrar guardado pendiente</ActionButton></>:<ActionButton mode="contained" icon="account-plus" loading={busy||generating} disabled={copyActive||!r.data||r.loading} onPress={createWithFocus}>Crear invitación</ActionButton>}
  </View></Accordion></Section>}
  {url?<Section title="Último enlace creado en este dispositivo"><Text>Destinatario: {currentLink&&currentLink.email}</Text><Text variant="bodySmall">{inviteLinkLifetimeCopy(Platform.OS)}</Text><Text selectable>{url}</Text><ActionButton icon="share-variant" disabled={frozen} onPress={()=>void share()}>Compartir enlace</ActionButton>{shareMessage?<Text>{shareMessage}</Text>:null}<Text>Trátalo como información privada. No lo publiques en redes.</Text></Section>:null}
 </>:null}
 {r.data?<> 
 <Section title="Invitaciones"><Accordion title={`Historial de invitaciones · ${r.data.invites.length}`} titleNumberOfLines={0}><View style={styles.gap}>{!r.data.invites.length?<Text variant="bodySmall">Aún no hay invitaciones.</Text>:<Text variant="bodySmall">{inviteLinkLifetimeCopy(Platform.OS)} Si no tienes un enlace anterior, revoca esa invitación y crea otra.</Text>}{r.data.invites.map(i=><RecordRow key={i.id} title={i.email}><View style={styles.row}><StateLabel label={i.state==='accepted'?'Aceptada':i.state==='revoked'?'Revocada':Date.parse(i.expires_at)<=Date.now()?'Vencida':'Pendiente'} icon="email-outline" />{i.state==='pending'?<ActionButton accessibilityLabel={`Revocar invitación de ${i.email}`} disabled={frozen||!draft||r.loading} onPress={()=>{confirmRead.current=r.data;confirmLabel.current=i.email;setConfirm({business_id:scope.businessId,operation_key:randomUUID(),action:'revoke_invite',invite_id:i.id,expected_version:i.version});}}>Revocar invitación</ActionButton>:null}</View><Text variant="bodySmall">Vence: {workshopDate(i.expires_at,timezone)}</Text></RecordRow>)}</View></Accordion></Section></>:null}
 <Portal><Dialog visible={confirm!==null||release} focusReturnId={headingId} onDismiss={()=>{setConfirm(null);setRelease(false);}}><Dialog.Title>{release?'Cerrar guardado pendiente':confirm?.action==='deactivate'?'Retirar acceso':'Revocar invitación'}</Dialog.Title><Dialog.Content>{confirmationTarget&&!release?<Text variant="titleMedium">{confirmationTarget}</Text>:null}<Text>{release?'Primero actualiza el equipo para comprobar si el cambio quedó guardado. Cerrar este guardado pendiente no deshace un cambio remoto y puede perder el enlace local si la respuesta de creación no llegó.':'El acceso o enlace dejará de estar autorizado. No se borrarán cuentas ni trabajos anteriores.'}</Text>{!release&&(r.loading||!!r.error||confirmationStale)?<Text>{r.loading||r.error?'Vuelve a consultar el equipo antes de confirmar este cambio.':'El equipo se actualizó. Vuelve y elige nuevamente a la persona o invitación.'}</Text>:null}</Dialog.Content><Dialog.Actions><ActionButton onPress={()=>{setConfirm(null);setRelease(false);}}>{release?'Conservar guardado pendiente':confirm?.action==='deactivate'?'Conservar acceso':'Conservar invitación'}</ActionButton><ActionButton disabled={busy||copyActive||(!release&&!draft?.pending&&(r.loading||!!r.error||confirmationStale))} onPress={()=>release?void releasePending():confirm&&void save(confirm)}>{release?'Cerrar guardado pendiente':confirm?.action==='deactivate'?'Retirar acceso':'Revocar invitación'}</ActionButton></Dialog.Actions></Dialog></Portal>
 </Page>;
}
