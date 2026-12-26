import {PendingTabWarning} from './PendingTabWarning';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {useFocusEffect} from '@react-navigation/native';
import {draftSavedCopy} from './draft-storage-copy';
import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import { useCallback,useEffect,useId,useMemo,useRef,useState } from 'react';
import { Platform, View } from 'react-native';
import { List, Portal, Text } from 'react-native-paper';
import { randomUUID } from 'expo-crypto';
import type { WorkshopReader } from '../data/workshop-read';
import type { SupabasePayments } from '../data/job-payments';
import { emptyPayment,type PaymentDraft,type PaymentDraftStore } from '../data/payment-drafts';
import type { ItemScope } from '../data/job-item-drafts';
import { ItemError,money } from '../domain/job-items';
import { normalizePayment,paymentAmount,paymentBalance,paymentErrorMessage,paymentMethods,type PaymentMethod,type PaymentSummary } from '../domain/job-payments';
import { ActionButton,DataState,workshopDate } from './components';
import { InfoHint, StateLabel } from './secondary-feedback';
import { Section,shortId,styles } from './shared';
import { OptionalNote } from './OptionalNote';
import { FieldFeedback as HelperText, FieldInput, FormFields, RecordRow } from './forms';
import { paymentFieldFeedback } from './field-feedback';
import {DraftEditSession} from '../data/draft-edit-session';
import {longTextWrap} from './text-wrap';
import {RetryFocus} from './retry-focus';
import {focusAttentionFeedback} from './attention-feedback';
import { useRemoteResource,useRefreshOnFocus } from './useRemoteResource';

function paymentCopyText(d:PaymentDraft){return (d.action==='record'?['Pago recibido',d.amount?'Importe (MXN): '+d.amount:'',d.date?'Fecha: '+d.date:'',d.method?'Método: '+(paymentMethods[d.method as PaymentMethod]??d.method):'',d.note?'Nota: '+d.note:'']:['Anulación de registro '+shortId(d.paymentId),d.reason?'Motivo: '+d.reason:'']).filter(Boolean).join('\n');}

export function PaymentsPanel({reader,writer,drafts,scope,owner,timezone,jobVersion,onSaved,onSummary}:{reader:WorkshopReader;writer:SupabasePayments;drafts:PaymentDraftStore;scope:ItemScope;owner:boolean;timezone:string;jobVersion:number;onSaved:()=>void;onSummary?:(summary:PaymentSummary|null)=>void}){
 const headingId=useId();
 const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);
 const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:PaymentDraft}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const copyText=copyActive?paymentCopyText(conflictCopy.draft):undefined;
 const [unconfirmedDraft,setUnconfirmedDraft]=useState<PaymentDraft|null>(null);
 const protectedText=[copyText,unconfirmedDraft?paymentCopyText(unconfirmedDraft):undefined].filter(Boolean).join('\n\n')||undefined;
 useDetailCopyRegistration(!!protectedText,protectedText);
 const load=useCallback((signal:AbortSignal)=>reader.payments(scope.actorId,scope.businessId,scope.jobId,signal),[reader,scope.actorId,scope.businessId,scope.jobId,jobVersion]);
 const resource=useRemoteResource(load,false);useRefreshOnFocus(resource.retry);
 useEffect(()=>{onSummary?.(resource.loading||resource.error?null:resource.data??null);},[onSummary,resource.loading,resource.error,resource.data]);
 const [draft,setDraft]=useState<PaymentDraft|null>(null),current=useRef<PaymentDraft|null>(null),saving=useRef(false),mounted=useRef(true),refreshAfterRecovery=useRef(false);
 const [ready,setReady]=useState(false),[restore,setRestore]=useState(0),[restoreError,setRestoreError]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dialog,setDialog]=useState<'save'|'discard'|null>(null);
 const [feedback,setFeedback]=useState<ReturnType<typeof paymentFieldFeedback>>(null);
 const [validationAttempt,setValidationAttempt]=useState(0);
 useEffect(()=>{mounted.current=true;let active=true;setReady(false);setRestoreError('');void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}}).catch(()=>{if(active)setRestoreError('No se pudo recuperar el borrador de pago. Podría haber un movimiento pendiente: revisa el historial antes de registrar otro. Si el problema continúa, contacta a soporte.');});return()=>{active=false;mounted.current=false;};},[editorDrafts,scope.actorId,scope.businessId,scope.jobId,restore]);
 const commit=(d:PaymentDraft)=>{if(copyActive||saving.current||current.current?.pending)return;current.current=d;setUnconfirmedDraft(d);setDraft(d);setNotice('');setError('');setFeedback(null);void editorDrafts.write(scope,d).then(()=>{if(mounted.current&&current.current===d){setUnconfirmedDraft(null);setNotice(draftSavedCopy(Platform.OS));}}).catch(e=>{if(mounted.current&&current.current===d){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}else setError(paymentErrorMessage(new ItemError('STORAGE_ERROR')));}});};
 const locked=busy||!ready||!!draft?.pending||copyActive;
 const entryInput=useRef<{focus:()=>void}>(null);
 const routeActive=useRef(false),restoreFocus=useRef(new RetryFocus()).current,restoreErrorId=useId();
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;restoreFocus.cancel();};},[restoreFocus]));
 useEffect(()=>()=>restoreFocus.cancel(),[editorDrafts,scope.actorId,scope.businessId,scope.jobId,restoreFocus]);
 useEffect(()=>{if(!routeActive.current){restoreFocus.cancel();return;}const result=restoreFocus.settle(!ready&&!restoreError,restoreError);if(result&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(result.failed?restoreErrorId:headingId),result.origin,document);},[ready,restoreError,restoreFocus,restoreErrorId,headingId]);
 const retryRestore=()=>{if(!routeActive.current||busy||!restoreError)return;if(Platform.OS==='web')restoreFocus.arm(document.activeElement,restoreError);setRestore(n=>n+1);};
 useEffect(()=>{if(Platform.OS==='web'&&routeActive.current&&document.activeElement===document.body&&draft&&!locked)entryInput.current?.focus();},[draft?.action]);
 const update=(change:Partial<PaymentDraft>)=>{if(current.current&&!locked){setFeedback(null);commit({...current.current,...change});}};
 const requestFor=(d:PaymentDraft)=>normalizePayment({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),...(d.action==='record'?{action:'record',amount_cents:paymentAmount(d.amount),paid_on:d.date,method:d.method||null,note:d.note}:{action:'void',payment_id:d.paymentId,reason:d.reason})});
 const confirm=()=>{if(copyActive||saving.current||!ready||!current.current||!resource.data||resource.loading||resource.error||current.current.action==='record'&&resource.data.status==='cancelled'||current.current.action==='void'&&!owner)return;setFeedback(null);try{const r=requestFor(current.current);if(r.action==='record'&&resource.data&&r.paid_on>resource.data.day)throw new ItemError('VALIDATION_ERROR','date');setError('');setDialog('save');}catch(e){const f=paymentFieldFeedback(e);setFeedback(f);if(f)setValidationAttempt(value=>value+1);setError(f?'':paymentErrorMessage(e));}};
 const save=async()=>{
  if(copyActive||saving.current||!ready||!current.current)return;if(!current.current.pending&&(!resource.data||resource.loading||resource.error||current.current.action==='record'&&resource.data.status==='cancelled'||current.current.action==='void'&&!owner)){setDialog(null);setError('No se puede registrar el movimiento con la información actual. Actualiza los pagos y revisa el estado del trabajo.');return;}const retryingPending=!!current.current.pending;saving.current=true;setBusy(true);setError('');setFeedback(null);setDialog(null);
  try{const d=current.current;const request=d.pending??requestFor(d);const frozen={...d,pending:request};current.current=frozen;setDraft(frozen);await editorDrafts.write(scope,frozen);if(mounted.current&&current.current===frozen)setUnconfirmedDraft(null);
   await writer.write(scope,request);let cleared=false;try{cleared=await editorDrafts.clear(scope,request.operation_key);}catch{/* The movement is confirmed; reread local state before further actions. */}
   if(cleared===false){if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('El movimiento se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');refreshAfterRecovery.current=true;resource.retry();}return;}
   if(mounted.current){current.current=null;setDraft(null);setNotice(d.action==='record'?'Pago registrado.':'Registro anulado. No se realizó ninguna devolución.');resource.retry();onSaved();}
  }catch(e){if(mounted.current){const uncertain=e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending;const f=uncertain?null:paymentFieldFeedback(e);setFeedback(f);setError(uncertain?'No se pudo confirmar el intento anterior. Conserva el borrador y contacta a soporte antes de registrar otro movimiento.':f?'':paymentErrorMessage(e));if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}if(e instanceof ItemError&&['VALIDATION_ERROR','ALREADY_VOIDED','JOB_CLOSED','REFERENCE_UNAVAILABLE'].includes(e.code)&&!uncertain&&current.current?.pending){const frozen=current.current;try{const d=await editorDrafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!d){setReady(false);setRestoreError('El borrador cambió. Vuelve a consultar antes de editar.');}else{current.current=d;setDraft(d);resource.retry();onSaved();}}catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar el borrador. Vuelve a consultar.');}}}}}
  finally{saving.current=false;if(mounted.current)setBusy(false);}
 };
 const data=resource.data,balance=data?paymentBalance(data):null;
 const voided=new Set(data?.entries.filter(e=>e.kind==='void').map(e=>e.relates_to)??[]);
 return <Section headingId={headingId} title="Pagos y anticipos">
  <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  <View nativeID={restoreErrorId} accessibilityLabel={restoreError||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={!ready&&!restoreError} error={!conflictCopy&&restoreError==='El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.'?'El borrador cambió en otra pantalla. Vuelve a consultar antes de continuar.':restoreError} onRetry={retryRestore}/></View>
  {copyActive?<View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{copyText}</Text><DiscardUnsavedCopyButton onDiscard={()=>setConflictCopy(null)} focusReturnId={headingId}/></View>:null}
  {data&&balance?<>
   <StateLabel label={balance.label} icon="cash-multiple" />
   <Text>Total registrado: {money(data.total_registered_cents)}{!balance.complete?' · Incompleto':''}</Text>
   <Text>Pagado neto: {money(data.paid_cents)}</Text>
   {balance.balance!==null?<RecordRow title={balance.balance<0?'Saldo a favor':'Saldo pendiente'}><Text variant="titleLarge">{money(balance.balance<0?-balance.balance:balance.balance)}</Text></RecordRow>:null}
   {!balance.complete?<Text>{data.item_count===0?'Todavía no hay conceptos registrados.':data.unpriced_count===1?'1 concepto sin precio.':`${data.unpriced_count} conceptos sin precio.`} {data.status==='cancelled'?(!draft?.pending&&draft?.action==='record'&&!resource.loading&&!resource.error?'':'No se registran nuevos pagos en un trabajo cancelado.'):'Puedes registrar un anticipo; no acredita que el total esté liquidado.'}</Text>:null}
   <InfoHint>Importes registrados actuales, no presupuesto aceptado. Los pagos no cambian el estado del trabajo.</InfoHint>
  </>:null}
  {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}<DataState error={error}/>
  {!draft&&ready&&data&&!resource.loading&&!resource.error&&data.status!=='cancelled'?<ActionButton mode="contained" icon="cash-plus" disabled={copyActive} onPress={()=>commit(emptyPayment(data.day))}>Registrar pago</ActionButton>:null}
  {draft?<>
   {draft.pending?<><Text>{draft.action==='void'?'Anulación pendiente de confirmación.':'Pago pendiente de confirmación.'} Reintenta los mismos datos sin crear otro movimiento.</Text><PendingTabWarning/></>:null}
   {draft.action==='record'?<>
    <Text variant="bodySmall">Registra dinero que ya recibiste. Esta acción no cobra una tarjeta ni hace una transferencia.</Text>
    <FormFields><FieldInput inputRef={entryInput} label="Importe recibido (MXN) *" accessibilityLabel="Importe recibido" keyboardType="decimal-pad" value={draft.amount} disabled={locked} onChangeText={amount=>update({amount})} maxLength={15} validationAttempt={validationAttempt} message={feedback?.field==='amount'?feedback.message:undefined}/>
    <FieldInput label="Fecha del pago *" accessibilityLabel="Fecha del pago" helper="Formato AAAA-MM-DD" value={draft.date} disabled={locked} onChangeText={date=>update({date})} maxLength={10} validationAttempt={validationAttempt} message={feedback?.field==='date'?feedback.message:undefined}/></FormFields>
    <Text>Método de pago</Text><View style={styles.row}>{(['',...Object.keys(paymentMethods)] as (PaymentMethod|'')[]).map(method=><ActionButton key={method||'none'} compact mode={draft.method===method?'contained-tonal':'text'} disabled={locked} accessibilityLabel={`${method?paymentMethods[method]:'Sin indicar'}${draft.method===method?', seleccionado':''}`} onPress={()=>update({method})}>{method?paymentMethods[method]:'Sin indicar'}</ActionButton>)}</View>
    {feedback?.field==='method'?<HelperText type="error" accessibilityRole="alert">{feedback.message}</HelperText>:null}
    <OptionalNote value={draft.note} onChange={note=>update({note})} disabled={locked} label="Nota del pago" error={feedback?.field==='note'} errorMessage={feedback?.field==='note'?feedback.message:undefined}/>
   </>:<><Text>Anular registro {shortId(draft.paymentId)}. Se conserva el original; no devuelve dinero.</Text><FieldInput inputRef={entryInput} label="Motivo de anulación *" accessibilityLabel="Motivo de anulación" value={draft.reason} disabled={locked} onChangeText={reason=>update({reason})} multiline maxLength={2000} validationAttempt={validationAttempt} message={feedback?.field==='reason'?feedback.message:undefined}/></>}
   {!draft.pending&&(!data||resource.loading||resource.error)?<Text variant="bodySmall">{resource.loading?'Espera a que termine la consulta para registrar el movimiento.':'Reintenta la consulta de pagos antes de guardar.'}</Text>:null}
   {!draft.pending&&draft.action==='void'&&!owner?<Text variant="bodySmall">Solo el propietario puede anular un pago. Puedes conservar o descartar este borrador.</Text>:null}
   {!draft.pending&&draft.action==='record'&&data?.status==='cancelled'&&!resource.loading&&!resource.error?<Text variant="bodySmall">No se registran nuevos pagos en un trabajo cancelado. Puedes conservar o descartar este borrador.</Text>:null}
   <ActionButton mode="contained" loading={busy} disabled={copyActive||!ready||!draft.pending&&(!data||resource.loading||!!resource.error||draft.action==='record'&&data.status==='cancelled'||draft.action==='void'&&!owner)} onPress={()=>draft.pending?void save():confirm()}>{draft.pending?'Reintentar guardado':draft.action==='record'?'Registrar pago':'Anular registro'}</ActionButton>
   {!draft.pending?<ActionButton disabled={copyActive||busy||!ready} onPress={()=>setDialog('discard')}>Descartar borrador</ActionButton>:null}
  </>:null}
  {data?<Accordion title={`Historial de pagos · ${data.entries.length} ${data.entries.length===1?'movimiento':'movimientos'}`}>
   {!data.entries.length?<Text>Sin movimientos registrados.</Text>:null}
   {[...data.entries].reverse().map(entry=><RecordRow key={entry.id} title={`${entry.kind==='void'?'Anulación':'Pago'} · ${money(entry.amount_cents)}${entry.kind==='payment'&&voided.has(entry.id)?' · Anulado':''}`}>
    <Text>Fecha del pago: {entry.paid_on} · {entry.method?paymentMethods[entry.method]:'Método sin indicar'}</Text>
    <Text variant="bodySmall">Registrado: {workshopDate(entry.created_at,timezone)} · Usuario {shortId(entry.created_by)}</Text>
    {entry.note?<Text>{entry.note}</Text>:null}{entry.reason?<Text>Motivo: {entry.reason} · Pago {shortId(entry.relates_to!)}</Text>:null}
    {owner&&!draft&&ready&&!resource.loading&&!resource.error&&entry.kind==='payment'&&!voided.has(entry.id)?<ActionButton compact disabled={copyActive} onPress={()=>commit({...emptyPayment(data.day),action:'void',paymentId:entry.id})}>Anular registro</ActionButton>:null}
   </RecordRow>)}
  </Accordion>:null}
  <Portal><Dialog visible={dialog!==null} focusReturnId={headingId} dismissable={!busy} onDismiss={()=>setDialog(null)}>
   <Dialog.Title>{dialog==='discard'?'Descartar borrador':draft?.action==='void'?'Confirmar anulación':'Confirmar pago recibido'}</Dialog.Title>
   <Dialog.Content><Text>{dialog==='discard'?'Solo se borra el borrador; no cambia movimientos registrados.':draft?.action==='void'?'Se añadirá una corrección al historial. No se devolverá dinero.':`Registrar ${draft?.amount??''} MXN recibidos el ${draft?.date??''}. No procesa un cobro bancario.`}</Text></Dialog.Content>
   <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDialog(null)}>Conservar borrador</ActionButton><ActionButton disabled={busy||!ready} onPress={()=>{
    if(copyActive)return;if(dialog==='save'){void save();return;}if(saving.current||current.current?.pending)return;saving.current=true;setBusy(true);void editorDrafts.discardIfUnchanged(scope,current.current!).then(removed=>{if(mounted.current&&!removed){current.current=null;setDraft(null);setDialog(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');return;}if(mounted.current){current.current=null;setUnconfirmedDraft(null);setDraft(null);setDialog(null);setNotice('Borrador descartado.');}}).catch(e=>{if(mounted.current){setDialog(null);setError(paymentErrorMessage(e));}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
   }}>{dialog==='discard'?'Descartar borrador':draft?.action==='void'?'Anular registro':'Registrar pago'}</ActionButton></Dialog.Actions>
  </Dialog></Portal>
 </Section>;
}
