import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {Platform} from 'react-native';
import {draftSavedCopy} from './draft-storage-copy';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {DraftEditSession} from '../data/draft-edit-session';
import {Portal,Text} from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import {DetailsDrafts,type DetailsDraft,type DetailsScope} from '../data/details-drafts';
import {createReceptionStorage} from '../data/reception-storage';
import type {WorkshopReader} from '../data/workshop-read';
import {normalizeDetails} from '../domain/job-details';
import {ItemError} from '../domain/job-items';
import type {Job} from '../domain/types';
import {Section} from './shared';
import {longTextWrap} from './text-wrap';
import {ActionButton,DataState} from './components';
import {FieldInput} from './forms';
import {Dialog} from './AppDialog';

function diagnosisCopyText(d:DetailsDraft){return `Diagnóstico: ${d.diagnosis || 'Sin diagnóstico'}\nMotivo: ${d.reason || 'Sin motivo'}`;}

export function DiagnosisPanel({reader,scope,job,onSaved}:{reader:WorkshopReader;scope:DetailsScope;job:Job;onSaved:()=>void}){
 const headingId=useId();
 const drafts=useMemo(()=>new DetailsDrafts(createReceptionStorage()),[]);
 const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);
 const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:DetailsDraft}|null>(null);
 const copyText=conflictCopy?.scope===copyScope?diagnosisCopyText(conflictCopy.draft):undefined;
 const [unconfirmedDraft,setUnconfirmedDraft]=useState<DetailsDraft|null>(null);
 const protectedText=[copyText,unconfirmedDraft?diagnosisCopyText(unconfirmedDraft):undefined].filter(Boolean).join('\n\n')||undefined;
 useDetailCopyRegistration(!!protectedText,protectedText);
 const [draft,setDraft]=useState<DetailsDraft|null>(null),current=useRef<DetailsDraft|null>(null),alive=useRef(true),saving=useRef(false),refreshAfterRecovery=useRef(false);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[reasonError,setReasonError]=useState(false);
 const [editing,setEditing]=useState(false);
 const [lengthError,setLengthError]=useState<''|'diagnosis'|'reason'>(''),[validationAttempt,setValidationAttempt]=useState(0);
 const [discardOpen,setDiscardOpen]=useState(false);
 useEffect(()=>{alive.current=true;let active=true;setReady(false);setError('');void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);setError('');if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}}).catch(()=>{if(active)setError('No se pudo recuperar el borrador del diagnóstico. Reintenta sin borrar los datos.');});return()=>{active=false;alive.current=false;};},[editorDrafts,scope.actorId,scope.businessId,scope.jobId,attempt]);
 const copyActive=conflictCopy?.scope===copyScope;
 const closed=job.status==='delivered'||job.status==='cancelled',locked=busy||!!draft?.pending||closed||copyActive;
 const conflict=()=>{if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDiscardOpen(false);setReady(false);setError('El borrador cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');};
 const change=(values:Partial<Pick<DetailsDraft,'diagnosis'|'reason'>>)=>{
  if(locked||!ready||saving.current)return;
  if(values.diagnosis!==undefined&&Array.from(values.diagnosis).length>4000||values.reason!==undefined&&Array.from(values.reason).length>1000){setError('');setLengthError(values.diagnosis!==undefined&&Array.from(values.diagnosis).length>4000?'diagnosis':'reason');setValidationAttempt(value=>value+1);return;}
  const d={...(current.current??{version:1 as const,baseVersion:job.version,original:job.diagnosis,diagnosis:job.diagnosis??'',reason:'',pending:null}),...values};
  current.current=d;setUnconfirmedDraft(d);setDraft(d);setError('');setReasonError(false);setLengthError('');setNotice('');
  void editorDrafts.write(scope,d).then(()=>{if(alive.current&&current.current===d){setUnconfirmedDraft(null);setNotice(draftSavedCopy(Platform.OS));}}).catch(e=>{if(alive.current&&current.current===d){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')conflict();else setError('No se pudo guardar el borrador. Reintenta antes de salir.');}});
 };
 const discard=async()=>{if(copyActive||saving.current||!current.current||current.current.pending)return;const expected=current.current;saving.current=true;setBusy(true);try{const removed=await editorDrafts.discardIfUnchanged(scope,expected);if(!removed){if(alive.current){setDiscardOpen(false);setReady(false);setError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');}return;}if(alive.current){current.current=null;setUnconfirmedDraft(null);setDraft(null);setEditing(false);setDiscardOpen(false);setError('');setReasonError(false);setLengthError('');setNotice('Borrador descartado. El diagnóstico registrado no cambió.');}}catch{if(alive.current){setDiscardOpen(false);setError('No se pudo descartar el borrador.');}}finally{saving.current=false;if(alive.current)setBusy(false);}};
 const save=async()=>{
  if(copyActive||saving.current||!ready||!current.current)return;const retryingPending=!!current.current.pending;saving.current=true;setBusy(true);setError('');setReasonError(false);let frozen=current.current;
  try{
   if(!frozen.pending&&frozen.original!==null&&frozen.original!==(frozen.diagnosis.trim()||null)&&!frozen.reason.trim()){setReasonError(true);throw new ItemError('REASON_REQUIRED');}
   const request=frozen.pending??normalizeDetails({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),expected_version:frozen.baseVersion,changes:{diagnosis:frozen.diagnosis},reason:frozen.reason});
   frozen={...frozen,pending:request};current.current=frozen;setDraft(frozen);await editorDrafts.write(scope,frozen);if(alive.current&&current.current===frozen)setUnconfirmedDraft(null);
   await reader.updateDetails(scope.actorId,request);let cleared=false;try{cleared=await editorDrafts.clear(scope,request.operation_key);}catch{/* The update is confirmed; reread local state before further edits. */}
   if(cleared===false){if(alive.current){current.current=null;setDraft(null);setReady(false);setError('El diagnóstico se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');refreshAfterRecovery.current=true;}return;}
   if(alive.current){current.current=null;setDraft(null);setEditing(false);setNotice('Diagnóstico guardado.');onSaved();}
  }catch(e){
   if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(alive.current)conflict();return;}
   if(e instanceof ItemError&&['VERSION_CONFLICT','VALIDATION_ERROR','JOB_CLOSED','REASON_REQUIRED','REFERENCE_UNAVAILABLE','LIMIT_REACHED'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&retryingPending)&&frozen.pending){
    try{const previous=frozen,released=await editorDrafts.releasePending(scope,frozen.pending.operation_key);if(!alive.current||current.current!==previous)return;if(!released){setReady(false);setError('El borrador cambió. No se modificó; vuelve a consultar.');return;}frozen=released;current.current=released;setDraft(released);onSaved();}catch{if(alive.current){setReady(false);setError('No se pudo confirmar el borrador. Vuelve a consultar.');}return;}
   }
   if(e instanceof ItemError&&e.code==='STORAGE_ERROR'){try{const stored=await drafts.read(scope);if(stored?.pending&&alive.current){current.current=stored;setDraft(stored);}}catch{/* Never replace an unreadable durable intent. */}}
   if(alive.current){if(e instanceof ItemError&&e.code==='REASON_REQUIRED'){setReasonError(true);setValidationAttempt(value=>value+1);setError('');}else setError(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending?'No se confirmó el intento anterior. Conserva el borrador y contacta a soporte antes de modificarlo.':e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'El guardado del diagnóstico aún no está habilitado. Conserva tu borrador y contacta a soporte.':e instanceof ItemError&&e.code==='VERSION_CONFLICT'?'El trabajo cambió. Conservamos el borrador; revisa los datos actuales. Para empezar con la nueva versión, descarta este borrador.':e instanceof ItemError&&e.code==='JOB_CLOSED'?'El trabajo está cerrado. Conservamos el borrador sin modificarlo.':'No se confirmó el guardado. Conserva el borrador y reintenta sin cambiar los datos.');}
  }finally{saving.current=false;if(alive.current)setBusy(false);}
 };
 return <Section title="Diagnóstico" headingId={headingId}>
  <AttentionReadState headingId={headingId} loading={!ready&&!error} error={!ready?error:''} onRetry={()=>setAttempt(x=>x+1)}/>
  {ready?<DataState error={error}/>:null}
  {copyActive?<><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{copyText}</Text><DiscardUnsavedCopyButton onDiscard={()=>setConflictCopy(null)} focusReturnId={headingId}/></>:null}
  {ready?<>
   {closed?<Text>Trabajo cerrado. El diagnóstico se conserva para consulta.</Text>:null}
   {draft?.pending?<><Text>Guardado pendiente de confirmar. Reintenta con los mismos datos para evitar duplicarlo.</Text><PendingTabWarning/></>:null}
   {!draft&&(!editing||closed)?<Text style={longTextWrap}>{job.diagnosis??'Sin diagnóstico registrado.'}</Text>:<FieldInput label="Diagnóstico (opcional)" multiline maxLength={8000} editable={!locked} message={lengthError==='diagnosis'?'Admite hasta 4,000 caracteres. Conservamos el borrador anterior.':undefined} validationAttempt={validationAttempt} helper="Hasta 4,000 caracteres. Se conserva el borrador al salir." value={draft?.diagnosis??job.diagnosis??''} onChangeText={diagnosis=>change({diagnosis})}/>}
   {!closed&&!draft&&!editing?<ActionButton disabled={copyActive} icon="pencil-outline" onPress={()=>{if(!copyActive)setEditing(true);}}>{job.diagnosis?'Editar diagnóstico':'Agregar diagnóstico'}</ActionButton>:null}
   {editing&&!draft?<ActionButton onPress={()=>setEditing(false)}>Volver</ActionButton>:null}
   {draft?.original!==null&&draft&&draft.original!==(draft.diagnosis.trim()||null)?<FieldInput label="Motivo de la corrección" multiline maxLength={2000} editable={!locked} message={reasonError?'Indica el motivo de la corrección.':lengthError==='reason'?'Admite hasta 1,000 caracteres. Conservamos el borrador anterior.':undefined} validationAttempt={validationAttempt} helper="Hasta 1,000 caracteres." value={draft.reason} onChangeText={reason=>change({reason})}/>:null}
   {notice?<Text>{notice}</Text>:null}
   {draft?<><ActionButton mode="contained" loading={busy} disabled={copyActive||closed&&!draft.pending} onPress={()=>void save()}>{draft.pending?'Reintentar guardado':'Guardar diagnóstico'}</ActionButton>{!draft.pending?<ActionButton disabled={busy||copyActive} onPress={()=>{if(!copyActive)setDiscardOpen(true);}}>Descartar borrador</ActionButton>:null}</>:null}
  </>:null}
  <Portal><Dialog visible={discardOpen} dismissable={!busy} onDismiss={()=>{if(!busy)setDiscardOpen(false);}}>
   <Dialog.Title>Descartar edición del diagnóstico</Dialog.Title><Dialog.Content><Text>Solo se quitará este borrador del dispositivo. El diagnóstico registrado en el trabajo no se modifica.</Text></Dialog.Content>
   <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDiscardOpen(false)}>Conservar borrador</ActionButton><ActionButton disabled={busy} onPress={()=>void discard()}>Descartar edición</ActionButton></Dialog.Actions>
  </Dialog></Portal>
 </Section>;
}
