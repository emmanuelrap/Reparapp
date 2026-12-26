import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {draftSavedCopy} from './draft-storage-copy';
import { Dialog } from './AppDialog';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { Portal, Text } from 'react-native-paper';
import { FieldInput } from './forms';
import { followupFieldFeedback } from './field-feedback';
import { randomUUID } from 'expo-crypto';
import { normalizeFollowup, validateFollowup, workshopDay, jobTransitions, requiresTransitionReason, FollowupError } from '../domain/job-followup';
import { ItemError, itemErrorMessage } from '../domain/job-items';
import type { JobStatus } from '../domain/types';
import type { WorkshopReader } from '../data/workshop-read';
import type { ItemScope } from '../data/job-item-drafts';
import type { SupabaseFollowup, FollowupState } from '../data/job-followup';
import type { FollowupDraftStore, FollowupDraft } from '../data/followup-drafts';
import { ActionButton, DataState, JobStatusBadge, statusLabels } from './components';
import { Section, styles } from './shared';
import { followupActions, transitionAction, type FollowupAction } from '../domain/followup-actions';
import { useRemoteResource, useRefreshOnFocus } from './useRemoteResource';
import { followupReadError } from './followup-read-error';
import {DraftEditSession} from '../data/draft-edit-session';
import {longTextWrap} from './text-wrap';

function followupCopyText(d:FollowupDraft){return [d.action==='set_estimate'?'Fecha estimada':'Cambio de estado',d.action==='change_status'?'Estado: '+statusLabels[d.status]:'',d.date?'Fecha: '+d.date:'',d.reason?'Motivo: '+d.reason:''].filter(Boolean).join('\n');}

export function FollowupPanel({reader,writer,drafts,scope,timezone,jobVersion,jobLabel,onSaved,onState}:{reader:WorkshopReader;writer:SupabaseFollowup;drafts:FollowupDraftStore;scope:ItemScope;timezone:string;jobVersion:number;jobLabel:string;onSaved:()=>void;onState:(state:FollowupState|null)=>void}) {
 const headingId=useId();
 const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);
 const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:FollowupDraft}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const copyText=copyActive?followupCopyText(conflictCopy.draft):undefined;
 const [unconfirmedDraft,setUnconfirmedDraft]=useState<FollowupDraft|null>(null);
 const protectedText=[copyText,unconfirmedDraft?followupCopyText(unconfirmedDraft):undefined].filter(Boolean).join('\n\n')||undefined;
 useDetailCopyRegistration(!!protectedText,protectedText);
 // Item/payment mutations also advance the job version. Refresh the read, not an existing draft or pending intent.
 const load=useCallback((signal:AbortSignal)=>reader.followup(scope.actorId,scope.businessId,scope.jobId,signal),[reader,scope.actorId,scope.businessId,scope.jobId,jobVersion]);
 const resource=useRemoteResource(load,false,followupReadError);useRefreshOnFocus(resource.retry);
 const [draft,setDraft]=useState<FollowupDraft|null>(null),current=useRef<FollowupDraft|null>(null),saving=useRef(false),mounted=useRef(true),refreshAfterRecovery=useRef(false);
 const [ready,setReady]=useState(false),[attempt,setAttempt]=useState(0),[restoreError,setRestoreError]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dialog,setDialog]=useState<'confirm'|'discard'|'reload'|null>(null);
 const [feedback,setFeedback]=useState<ReturnType<typeof followupFieldFeedback>>(null);
 const [validationAttempt,setValidationAttempt]=useState(0);
 useEffect(()=>{onState(resource.loading||resource.error?null:resource.data??null);},[resource.data,resource.loading,resource.error,onState]);
 useEffect(()=>{mounted.current=true;let active=true;setReady(false);setRestoreError('');void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}}).catch(()=>{if(active)setRestoreError('No se pudo recuperar el borrador de seguimiento.');});return()=>{active=false;mounted.current=false;};},[editorDrafts,scope.actorId,scope.businessId,scope.jobId,attempt]);
 const commit=(d:FollowupDraft)=>{current.current=d;setUnconfirmedDraft(d);setDraft(d);setNotice('');setError('');setFeedback(null);void editorDrafts.write(scope,d).then(()=>{if(mounted.current&&current.current===d){setUnconfirmedDraft(null);setNotice(draftSavedCopy(Platform.OS));}}).catch(e=>{if(mounted.current&&current.current===d){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}else setError('No se pudo guardar el borrador. Reintenta antes de salir.');}});};
 const start=(action:FollowupDraft['action'],base:FollowupState,target?:JobStatus)=>{if(copyActive||saving.current||current.current?.pending)return;commit(makeDraft(action,base,target));};
 const makeDraft=(action:FollowupDraft['action'],base:FollowupState,target?:JobStatus):FollowupDraft=>{
  const status=target&&jobTransitions[base.status].includes(target)?target:followupActions(base.status).primary?.target??jobTransitions[base.status][0]??base.status;
  return {schema_version:1,action,base,date:action==='set_estimate'?base.planned_delivery_date??'':status==='delivered'?workshopDay(new Date(),timezone):'',status,reason:'',pending:null};
 };
 const locked=busy||!ready||!!draft?.pending||copyActive;
 const update=(values:Partial<Pick<FollowupDraft,'date'|'reason'|'status'>>)=>{if(current.current&&!locked)commit({...current.current,...values});};
 const requestFor=(d:FollowupDraft)=>{
  const request=normalizeFollowup({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),expected_job_version:d.base.job_version,action:d.action,...(d.action==='set_estimate'?{planned_delivery_date:d.date.trim()||null}:{status:d.status,reason:d.reason,delivered_on:d.status==='delivered'?d.date.trim()||null:null})});
  validateFollowup({status:d.base.status,receivedOn:workshopDay(new Date(d.base.created_at),timezone),deliveredOn:d.base.delivered_on},request,workshopDay(new Date(),timezone));
  return request;
 };
 const matchesCurrent=(d:FollowupDraft)=>!!resource.data&&!resource.loading&&!resource.error&&resource.data.job_version===d.base.job_version&&resource.data.status===d.base.status;
 useEffect(()=>{if(dialog==='confirm'&&draft&&!draft.pending&&!matchesCurrent(draft))setDialog(null);},[dialog,draft,resource.data,resource.loading,resource.error]);
 // Reject an incomplete capture in the form, before a dialog can restore focus over its field error.
 const confirm=()=>{if(copyActive||saving.current||!current.current||current.current.pending)return;if(!matchesCurrent(current.current)){setError('El trabajo cambió o no se pudo confirmar su estado. Revisa los datos actuales antes de guardar.');return;}setFeedback(null);try{requestFor(current.current);setError('');setDialog('confirm');}catch(e){const f=followupFieldFeedback(e);setFeedback(f);if(f)setValidationAttempt(value=>value+1);setError(f?'':'Revisa la fecha, el estado o el motivo antes de confirmar.');}};
 const save=async(selected?:FollowupDraft)=>{
  if(copyActive)return;
  if(selected&&!saving.current&&!current.current){current.current=selected;setDraft(selected);}
  if(saving.current||!ready||!current.current)return;if(!current.current.pending&&!matchesCurrent(current.current)){setDialog(null);setError('El trabajo cambió o no se pudo confirmar su estado. Revisa los datos actuales antes de guardar.');return;}const retryingPending=!!current.current.pending;saving.current=true;setBusy(true);setError('');setFeedback(null);setDialog(null);
  try{const d=current.current;const request=d.pending??requestFor(d);
   const frozen={...d,pending:request};current.current=frozen;setDraft(frozen);await editorDrafts.write(scope,frozen);if(mounted.current&&current.current===frozen)setUnconfirmedDraft(null);
   await writer.update(scope,request);let cleared=false;try{cleared=await editorDrafts.clear(scope,request.operation_key);}catch{/* The update is confirmed; reread local state before further edits. */}
   if(cleared===false){if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('El seguimiento se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');refreshAfterRecovery.current=true;resource.retry();}return;}
   if(mounted.current){current.current=null;setDraft(null);setNotice('Seguimiento actualizado.');resource.retry();onSaved();}
  }catch(e){if(mounted.current){const uncertain=e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending;const mapped=uncertain?null:followupFieldFeedback(e),active=current.current;const f=mapped&&active&&((mapped.field==='date'&&(active.action==='set_estimate'||active.status==='delivered'))||(mapped.field==='reason'&&requiresTransitionReason(active.base.status,active.status)))?mapped:null;setFeedback(f);if(f)setValidationAttempt(value=>value+1);setError(f?'':uncertain?'No se pudo confirmar el intento anterior. Conserva el borrador y contacta a soporte antes de cambiar el seguimiento.':e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'El seguimiento aún no está habilitado. Conserva tu borrador y contacta a soporte.':e instanceof ItemError&&e.code==='VERSION_CONFLICT'?'El trabajo cambió. Revisa los datos actuales antes de guardar.':e instanceof ItemError&&e.code==='INVALID_TRANSITION'?'Ese cambio de estado no está permitido. Revisa los datos actuales.':e instanceof ItemError&&e.code==='JOB_CLOSED'?'El trabajo está cerrado; no se puede cambiar su estimación.':e instanceof FollowupError?'Revisa la fecha, el estado o el motivo. La fecha efectiva no puede ser futura ni anterior a recepción.':itemErrorMessage(e));
   if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}if(e instanceof ItemError&&['VALIDATION_ERROR','VERSION_CONFLICT','INVALID_TRANSITION','JOB_CLOSED'].includes(e.code)&&!uncertain&&current.current?.pending){const frozen=current.current;try{const d=await editorDrafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!d){setReady(false);setRestoreError('El borrador cambió. Vuelve a consultar antes de editar.');}else{current.current=d;setDraft(d);resource.retry();onSaved();}}catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar el borrador. Vuelve a consultar.');}}}
  }}finally{saving.current=false;if(mounted.current)setBusy(false);}
 };
 const state=resource.data;
 const actions=state?followupActions(state.status):null;
 const choose=(action:FollowupAction)=>{
  if(copyActive||!state||!ready||resource.loading||resource.error||saving.current||current.current)return;
  const selected=makeDraft('change_status',state,action.target);
  if(action.quick)void save(selected);else commit(selected);
 };
 const { width } = useWindowDimensions();
 const selectedAction=draft?.action==='change_status'?transitionAction(draft.base.status,draft.status):null;
 return <Section title="Estado y entrega" headingId={headingId}>
  <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  <AttentionReadState headingId={headingId} loading={!ready&&!restoreError} error={!conflictCopy&&restoreError==='El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.'?'El borrador cambió en otra pantalla. Vuelve a consultar antes de continuar.':restoreError} onRetry={()=>setAttempt(n=>n+1)}/>
  {copyActive?<View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{copyText}</Text><DiscardUnsavedCopyButton onDiscard={()=>setConflictCopy(null)} focusReturnId={headingId}/></View>:null}
  {state?<><JobStatusBadge status={state.status} /><Text>Entrega estimada: {state.planned_delivery_date??'Sin fecha estimada'}</Text>
   {state.status==='delivered'?<Text>Entrega efectiva: {state.delivered_on??'Fecha pendiente de regularización'}</Text>:null}
  </>:null}
  {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}<DataState error={error}/>
  {!draft&&ready&&state&&!resource.loading&&!resource.error?<>
   <View style={width < 560 ? styles.gap : styles.row}>
    {actions?.primary?<ActionButton mode="contained" loading={busy} disabled={copyActive} onPress={()=>choose(actions.primary!)}>{actions.primary.label}</ActionButton>:null}
    {!['delivered','cancelled'].includes(state.status)?<ActionButton mode="outlined" icon="calendar-clock" disabled={busy||copyActive} onPress={()=>start('set_estimate',state)}>{state.planned_delivery_date?'Cambiar fecha':'Agregar fecha estimada'}</ActionButton>:null}
   </View>
   <View style={styles.row}>{actions?.secondary.map(action=><ActionButton key={action.target} mode="text" compact disabled={busy||copyActive}
    onPress={()=>choose(action)}>{action.label}{state.status==='completed'&&action.target==='in_progress'?' · En proceso':state.status==='cancelled'?' · Recibido':''}</ActionButton>)}</View>
  </>:null}
  {draft?<>
   {draft.pending?<><Text>Guardado pendiente: reintenta los mismos datos para evitar duplicados.</Text><PendingTabWarning/></>:null}
   {state&&(state.job_version!==draft.base.job_version||state.status!==draft.base.status)&&!draft.pending?<Text>El trabajo cambió. Conserva tu borrador y revisa los datos actuales antes de guardar.</Text>:null}
   {draft.action==='set_estimate'?<><FieldInput label="Fecha estimada" accessibilityLabel="Fecha estimada" helper="Formato AAAA-MM-DD" value={draft.date} disabled={locked} maxLength={10} validationAttempt={validationAttempt} message={feedback?.field==='date'?feedback.message:undefined} onChangeText={date=>update({date})}/><Text>Vacío: sin fecha estimada. No confirma entrega ni inicia garantía.</Text></>:<>
    <Text variant="titleSmall">{selectedAction?.label??'Cambio de estado'}: {statusLabels[draft.base.status]} → {statusLabels[draft.status]}</Text>
    {requiresTransitionReason(draft.base.status,draft.status)?<FieldInput label="Motivo *" accessibilityLabel="Motivo del cambio" value={draft.reason} disabled={locked} multiline maxLength={2000} validationAttempt={validationAttempt} message={feedback?.field==='reason'?feedback.message:undefined} onChangeText={reason=>update({reason})}/>:null}
    {draft.status==='delivered'?<><FieldInput label="Entrega efectiva *" accessibilityLabel="Fecha efectiva de entrega" helper="Formato AAAA-MM-DD" value={draft.date} disabled={locked} maxLength={10} message={feedback?.field==='date'?feedback.message:undefined} onChangeText={date=>update({date})}/><Text>Confirma que lo recibido fue entregado al cliente. Esta fecha inicia la garantía de mano de obra; no la de piezas.</Text></>:null}
    {draft.status==='completed'?<Text>Revisa los servicios y piezas pendientes. Terminar no los marca realizados ni acredita pago o entrega.</Text>:null}
   </>}
   {!draft.pending&&(!state||resource.loading||resource.error)?<Text>{resource.loading?'Espera a que termine la consulta para revisar el estado actual.':'Reintenta la consulta para revisar el estado actual antes de guardar.'}</Text>:null}
   <ActionButton mode="contained" loading={busy} disabled={copyActive||busy||!ready||!draft.pending&&!matchesCurrent(draft)} onPress={()=>draft.pending||draft.action==='set_estimate'||!selectedAction?.confirm?void save():confirm()}>{draft.pending?'Reintentar guardado':draft.action==='set_estimate'?'Guardar fecha':selectedAction?.label??'Guardar cambio'}</ActionButton>
   {!draft.pending?<>{state&&(state.job_version!==draft.base.job_version||state.status!==draft.base.status)?<ActionButton disabled={copyActive||busy||!ready||resource.loading||!!resource.error} onPress={()=>setDialog('reload')}>Revisar con datos actuales</ActionButton>:null}<ActionButton disabled={copyActive||busy||!ready} onPress={()=>setDialog('discard')}>Cancelar</ActionButton></>:null}
  </>:null}
  <Portal><Dialog visible={dialog!==null&&(dialog!=='confirm'||!!draft&&(!!draft.pending||matchesCurrent(draft)))} dismissable={!busy} onDismiss={()=>setDialog(null)}>
   <Dialog.Title>{dialog==='confirm'?'Confirmar cambio de estado':dialog==='reload'?'Reemplazar borrador':'Descartar borrador'}</Dialog.Title>
   <Dialog.Content><Text variant="titleSmall">{jobLabel}</Text><Text>{dialog==='confirm'?`Cambiar a ${draft?statusLabels[draft.status]:''}. Se guardará en el historial; no registra pagos ni envía mensajes.`:dialog==='reload'?'Se reemplazará este borrador con los datos actuales del trabajo.':'Solo se borrará este borrador; el trabajo registrado no cambia.'}</Text></Dialog.Content>
   <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDialog(null)}>Conservar borrador</ActionButton><ActionButton disabled={busy} onPress={()=>{
    if(copyActive)return;if(dialog==='confirm'){void save();return;}if(saving.current||current.current?.pending)return;
    if(dialog==='reload'){const expected=current.current;if(!state||!expected)return;const next=makeDraft(expected.action,state,expected.status);saving.current=true;setBusy(true);setDialog(null);void editorDrafts.replaceIfUnchanged(scope,expected,next).then(replaced=>{if(!mounted.current)return;if(!replaced){current.current=null;setDraft(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo reemplazamos; vuelve a consultar.');return;}current.current=next;setUnconfirmedDraft(null);setDraft(next);setFeedback(null);setError('');setNotice('Datos actuales cargados en el borrador.');}).catch(()=>{if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('No se pudo confirmar el borrador. Vuelve a consultar.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});return;}
    saving.current=true;setBusy(true);void editorDrafts.discardIfUnchanged(scope,current.current!).then(removed=>{if(mounted.current&&!removed){current.current=null;setDraft(null);setDialog(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');return;}if(mounted.current){current.current=null;setUnconfirmedDraft(null);setDraft(null);setDialog(null);setNotice('Borrador descartado. El estado y la fecha registrados no cambiaron.');}}).catch(()=>{if(mounted.current){setDialog(null);setError('No se pudo descartar el borrador.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
   }}>{dialog==='confirm'?selectedAction?.label??'Guardar cambio':dialog==='reload'?'Usar datos actuales':'Descartar borrador'}</ActionButton></Dialog.Actions>
  </Dialog></Portal>
 </Section>;
}
