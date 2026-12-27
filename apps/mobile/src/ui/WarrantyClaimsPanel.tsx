import {PendingTabWarning} from './PendingTabWarning';
import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useRef,useState} from 'react';import {AccessibilityInfo,Platform,View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import { List, Portal, Text } from 'react-native-paper';import {randomUUID} from 'expo-crypto';
import {RadioItem} from './RadioItem';
import {ClaimJournal,WarrantyClaims,claimLabels,type ClaimRequest,type WarrantyClaim} from '../data/warranty-claims';
import {ItemError} from '../domain/job-items';import type {MessageScope} from '../data/customer-message';import type {WorkshopReader} from '../data/workshop-read';
import {ActionButton,DataState} from './components';import {Section,styles} from './shared';import {useRemoteResource} from './useRemoteResource';
import { FieldFeedback as HelperText,FieldInput} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';import {useRefreshOnReveal} from './useRemoteResource';
import {RetryFocus} from './retry-focus';import {focusAttentionFeedback} from './attention-feedback';
import {focusSaveOutcome} from './save-feedback';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {longTextWrap} from './text-wrap';
type Props={service:WarrantyClaims;journal:ClaimJournal;reader:WorkshopReader;scope:MessageScope;owner:boolean};
function claimReadError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'La gestión de reclamaciones aún no está disponible. Contacta a soporte.':'No se pudieron consultar las reclamaciones. Actualiza sin borrar tu borrador.';}
export function WarrantyClaimsPanel(props:Props){const [open,setOpen]=useState(false),[visited,setVisited]=useState(false),headingId=useId();return <Section title="Reclamaciones de garantía" headingId={headingId}>
 <InfoHint>Registra la falla y consulta su seguimiento. Solo el propietario puede cerrar la reclamación con una evaluación.</InfoHint>
 <ActionButton icon="shield-alert-outline" accessibilityState={{expanded:open}} onPress={()=>{setVisited(true);setOpen(v=>!v);}}>{open?'Ocultar reclamaciones':'Consultar reclamaciones'}</ActionButton>
 {visited?<View style={!open?{display:'none'}:undefined} accessibilityElementsHidden={!open} importantForAccessibility={open?'auto':'no-hide-descendants'}><Claims key={props.scope.actorId+':'+props.scope.businessId+':'+props.scope.jobId} {...props} visible={open} headingId={headingId}/></View>:null}</Section>;}
function Claims({service,journal,reader,scope,owner,visible,headingId}:Props&{visible:boolean;headingId:string}){
 const load=useCallback(async(signal:AbortSignal)=>{const [claims,items]=await Promise.all([service.read(scope,signal),reader.jobItems(scope.actorId,scope.businessId,scope.jobId,signal)]);return {claims,items};},[service,reader,scope.actorId,scope.businessId,scope.jobId]);
 const resource=useRemoteResource(load,false,claimReadError),[pending,setPending]=useState<ClaimRequest|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(''),[restoreAttempt,setRestoreAttempt]=useState(0);
 const readState=useRef({loading:resource.loading,error:resource.error,data:resource.data});readState.current={loading:resource.loading,error:resource.error,data:resource.data};
 useRefreshOnReveal(visible,resource.retry);
 const readErrorId=useId(),readFocus=useRef(new RetryFocus()).current,storageErrorId=useId(),restoreFocus=useRef(new RetryFocus()).current,routeActive=useRef(false),saveOrigin=useRef<Element|null|undefined>(undefined);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;readFocus.cancel();restoreFocus.cancel();saveOrigin.current=undefined;};},[readFocus,restoreFocus]));
 // Only an explicit read retry owns focus; hiding or replacing its scope cancels it.
 useEffect(()=>()=>readFocus.cancel(),[load,readFocus]);
 useEffect(()=>{
  if(!visible||!routeActive.current){readFocus.cancel();return;}
  const result=readFocus.settle(resource.loading,resource.error);
  if(result&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(result.failed?readErrorId:headingId),result.origin,document);
 },[visible,resource.loading,resource.error,readErrorId,headingId,readFocus]);
 const retryRead=()=>{if(resource.loading||!visible||!routeActive.current)return;if(Platform.OS==='web')readFocus.arm(document.activeElement,resource.error);resource.retry();};
 useEffect(()=>()=>restoreFocus.cancel(),[journal,scope.actorId,scope.businessId,scope.jobId,restoreFocus]);
 useEffect(()=>{
  if(!visible||!routeActive.current){restoreFocus.cancel();return;}
  const result=restoreFocus.settle(!ready&&!storageError,storageError);
  if(result&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(result.failed?storageErrorId:headingId),result.origin,document);
 },[visible,ready,storageError,storageErrorId,headingId,restoreFocus]);
 const retryRestore=()=>{if(busy||!visible||!routeActive.current||!storageError)return;if(Platform.OS==='web')restoreFocus.arm(document.activeElement,storageError);setRestoreAttempt(n=>n+1);};
 const [itemId,setItemId]=useState(''),[problem,setProblem]=useState(''),[resolution,setResolution]=useState(''),[selected,setSelected]=useState<WarrantyClaim|null>(null);
 const [capturedItemName,setCapturedItemName]=useState('');
 const [decision,setDecision]=useState<'resolved'|'rejected'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[registrationOpen,setRegistrationOpen]=useState(false);const lock=useRef(false);
 const [durablePending,setDurablePending]=useState<ClaimRequest|null>(null);
 const [unsentCleanupFailed,setUnsentCleanupFailed]=useState(false);
 const [discardResolution,setDiscardResolution]=useState<WarrantyClaim|'back'|null>(null);
 const problemProtected=!!problem.trim()&&!(durablePending?.action==='create'&&durablePending.item_id===itemId&&durablePending.problem===problem.trim());
 const resolutionProtected=!!resolution.trim()&&!(durablePending?.action==='transition'&&durablePending.claim_id===selected?.id&&durablePending.resolution===resolution.trim());
 const itemName=resource.data?.items.find(item=>item.id===itemId)?.name??capturedItemName;
 const copyText=[problemProtected?`Reclamación${itemName?` (${itemName})`:''}\nFalla reportada: ${problem}`:'',resolutionProtected?`Evaluación y resolución${selected?` (${selected.snapshot.name})`:''}: ${resolution}`:''].filter(Boolean).join('\n\n');
 useDetailCopyRegistration(!!copyText,copyText);
 const pendingFeedbackId=useId();
 useEffect(()=>{if(!visible||!routeActive.current){saveOrigin.current=undefined;return;}if(busy||saveOrigin.current===undefined)return;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web')focusSaveOutcome({pending:!!pending,error,storageError,generalError:!!error&&!field,feedbackId:pendingFeedbackId,storageId:storageErrorId,headingId},origin,document);},[visible,busy,pending,error,field,storageError,pendingFeedbackId,headingId,storageErrorId]);
 const resolutionInput=useRef<{focus:()=>void}|null>(null);
 const [problemValidationAttempt,setProblemValidationAttempt]=useState(0);
 const [resolutionValidationAttempt,setResolutionValidationAttempt]=useState(0);
 const [itemValidationAttempt,setItemValidationAttempt]=useState(0),itemHost=useRef<View>(null),itemFeedbackId=useId();
 useEffect(()=>{if(field==='problem'||field==='item_id')setRegistrationOpen(true);},[field]);
 useEffect(()=>{if(selected&&!pending)resolutionInput.current?.focus();},[selected?.id,!!pending]);
 // A hidden journal read must not hydrate later; reveal starts a fresh scoped read.
 useEffect(()=>{if(!visible)return;let active=true;setReady(false);setStorageError('');void journal.recover(scope).then(entry=>{if(active){const r=entry?.request??null;setUnsentCleanupFailed(entry?.prepared??false);setPending(r);setDurablePending(r);setReady(true);}}).catch(()=>{if(active)setStorageError('No se pudo recuperar el guardado pendiente. No se reemplazará por un borrador vacío.');});return()=>{active=false;};},[journal,scope.actorId,scope.businessId,scope.jobId,restoreAttempt,visible]);
 const save=async(input:ClaimRequest)=>{if(lock.current||!ready||(!pending&&(readState.current.loading||!!readState.current.error||!readState.current.data)))return;const startingRead=readState.current.data;lock.current=true;setBusy(true);setError('');setField('');let request=pending??input;
  try{try{await journal.save(scope,request,'prepared');}catch(preparationError){
   let recovered:ClaimRequest|null=null;try{recovered=await journal.read(scope);}catch{}
   setPending(recovered??request);setDurablePending(recovered);throw preparationError;
  }setPending(request);setDurablePending(request);if(!pending&&(readState.current.loading||!!readState.current.error||readState.current.data!==startingRead)){try{await journal.clear(scope,request.operation_key,true);setPending(null);setDurablePending(null);setUnsentCleanupFailed(false);if(request.action==='create'){setItemId('');setCapturedItemName('');}setError('La información cambió o se está actualizando. La solicitud no se envió; consulta los datos y vuelve a elegir.');}catch{setUnsentCleanupFailed(true);setError('La solicitud no se envió, pero no se pudo cerrar el guardado pendiente. No la reintentes; contacta a soporte.');}return;}await journal.save(scope,request,'dispatch');if(!pending&&(readState.current.loading||!!readState.current.error||readState.current.data!==startingRead)){setError('La información cambió o se está actualizando. No se envió esta solicitud; revisa los datos antes de reintentar.');return;}await service.write(scope,request);const clearConfirmedCapture=()=>{if(request.action==='create'&&request.item_id===itemId&&request.problem===problem.trim())setProblem('');else if(request.action==='transition'&&request.status!=='reviewing'&&request.claim_id===selected?.id&&request.resolution===resolution.trim()){setSelected(null);setResolution('');setDecision(null);}};try{await journal.clear(scope,request.operation_key);}catch{setReady(false);clearConfirmedCapture();setStorageError('La reclamación se confirmó, pero no se pudo confirmar el guardado pendiente. Vuelve a consultar.');resource.retry();return;}setPending(null);setDurablePending(null);clearConfirmedCapture();resource.retry();}
  catch(e){const code=e instanceof ItemError?e.code:'',uncertain=code==='VALIDATION_ERROR'&&!!pending;setField(!uncertain&&e instanceof ItemError&&code==='VALIDATION_ERROR'&&['problem','resolution','item_id'].includes(e.field??'')?e.field!:'');
   if(!uncertain&&['VALIDATION_ERROR','VERSION_CONFLICT','INVALID_TRANSITION','REFERENCE_UNAVAILABLE','CLAIM_LIMIT'].includes(code)){try{await journal.clear(scope,request.operation_key);setPending(null);setDurablePending(null);}catch{setStorageError('No se pudo confirmar el almacenamiento. Conserva los datos y vuelve a intentar.');}if(['VERSION_CONFLICT','INVALID_TRANSITION'].includes(code)){setDecision(null);resource.retry();}}
   setError(uncertain?'No se confirmó el intento anterior. Consérvalo y contacta a soporte antes de registrar otra reclamación.':code==='ACCESS_DENIED'&&pending?'No se confirmó el intento anterior. Vuelve a la cuenta original con acceso activo y vuelve a intentarlo con los mismos datos.':code==='SESSION_CHANGED'?'La sesión cambió y no se confirmó el guardado. Vuelve a la cuenta original y vuelve a intentarlo con los mismos datos, sin crear otra reclamación.':code==='SETUP_REQUIRED'?'La gestión de reclamaciones aún no está disponible. Si tienes un borrador, consérvalo y contacta a soporte.':code==='VERSION_CONFLICT'?'Otra persona cambió esta reclamación. Consulta la versión actual antes de continuar.':code==='ACCESS_DENIED'?'Tu acceso no permite esta operación. Actualiza los accesos.':code==='INVALID_TRANSITION'?'La reclamación ya cambió de estado. Actualiza la lista.':code==='VALIDATION_ERROR'?'Describe la falla o la resolución antes de guardar.':'No se confirmó el guardado. Vuelve a intentarlo con los mismos datos, sin crear otra reclamación.');
  }finally{lock.current=false;setBusy(false);}
 };
 const saveWithFocus=(request:ClaimRequest)=>{if(lock.current||!ready||unsentCleanupFailed)return;if(Platform.OS==='web')saveOrigin.current=document.activeElement;void save(request);};
 const transition=(claim:WarrantyClaim,status:'reviewing'|'resolved'|'rejected'):ClaimRequest=>({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),action:'transition',claim_id:claim.id,item_id:null,expected_version:claim.version,problem:null,status,resolution:status==='reviewing'?null:resolution.trim()||null});
 const blocked=busy||!!pending||!ready||!!storageError||resource.loading||!!resource.error;
 const pendingItem=pending?.action==='create'&&!resource.loading&&!resource.error?resource.data?.items.find(item=>item.id===pending.item_id):undefined;
 const selectedCurrent=!!selected&&!resource.loading&&!resource.error&&!!resource.data?.claims.some(claim=>claim.id===selected.id&&claim.version===selected.version&&['received','reviewing'].includes(claim.status));
 useEffect(()=>{
  if(field!=='item_id'||!registrationOpen||!visible||blocked)return;
  if(Platform.OS==='web'){
   const node=itemHost.current as unknown;
   if(node instanceof HTMLElement){const target=node.querySelector<HTMLElement>('[role="radio"]:not([aria-disabled="true"])')??node;target.focus();target.scrollIntoView({block:'nearest',inline:'nearest'});}
  }else if(Platform.OS==='ios')AccessibilityInfo.announceForAccessibility('Elige el servicio o insumo de esta reclamación.');
 },[field,itemValidationAttempt,registrationOpen,visible,blocked]);
 return <View style={styles.gap}>
  <View nativeID={readErrorId} style={!resource.loading&&!resource.error?{display:'none'}:undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={resource.loading} error={resource.error} onRetry={retryRead}/></View>
  <View nativeID={storageErrorId} style={storageError?styles.gap:{display:'none'}} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>{storageError?<><Text accessibilityRole="alert">{storageError}</Text><ActionButton disabled={busy} onPress={retryRestore}>Recuperar guardado pendiente</ActionButton></>:null}</View>
  {error&&!field?<View nativeID={pendingFeedbackId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><Text accessibilityRole="alert">{error}</Text></View>:null}
  {pending?<><Text>Guardado pendiente. {unsentCleanupFailed?'Esta solicitud no se envió. Contacta a soporte si el guardado sigue pendiente.':'Reintenta los mismos datos para evitar duplicados.'}</Text>{pending.action==='create'&&!unsentCleanupFailed?<><Text>Si la reclamación aún no se registró, el reintento usará las condiciones vigentes del concepto. Revísalas antes de continuar; podrían haber cambiado.</Text>{pendingItem?<Text selectable style={longTextWrap}>{`Concepto actual: ${pendingItem.name}\nDuración: ${pendingItem.warranty_months===null?'Sin especificar':`${pendingItem.warranty_months} meses`}\nCubre: ${pendingItem.warranty_coverage??'Sin especificar'}\nExclusiones: ${pendingItem.warranty_exclusions??'Sin especificar'}${pendingItem.kind==='material'?`\nTienda: ${pendingItem.store_name??'Sin registrar'}\nCompra: ${pendingItem.purchased_on??'Sin registrar'}`:''}`}</Text>:<Text>{resource.loading?'Consultando las condiciones actuales del concepto…':resource.error?'No se pudieron consultar las condiciones actuales del concepto. Actualiza la información antes de revisarlas.':'El concepto de esta reclamación no aparece en la información actual. Consulta el trabajo antes de continuar.'}</Text>}<Text selectable style={longTextWrap}>{`Falla reportada: ${pending.problem??'Sin registrar'}`}</Text></>:null}<PendingTabWarning/>{!unsentCleanupFailed?<ActionButton mode="contained" disabled={busy||!!storageError} loading={busy} onPress={()=>saveWithFocus(pending)}>Reintentar guardado</ActionButton>:null}</>:null}
  {copyText&&(resource.loading||resource.error||pending)?<View style={styles.gap}><Text variant="titleMedium">Borrador sin guardar</Text><Text>Esta copia permanece en esta pantalla. Puedes seleccionarla y copiarla.</Text><Text selectable style={longTextWrap}>{copyText}</Text></View>:null}
  {!resource.loading&&!resource.error&&resource.data?<>
   {!resource.data.claims.length?<Text>No hay reclamaciones registradas.</Text>:null}
   {resource.data.claims.map(c=><Accordion key={c.id} title={c.snapshot.name} titleNumberOfLines={0} description={claimLabels[c.status]}>
    <View style={styles.gap}>
    <StateLabel icon="shield-alert-outline" label={claimLabels[c.status]}/>
    <Text>Falla: {c.problem}</Text><Text>Responsable de garantía: {c.snapshot.kind==='service'?'Negocio · Mano de obra':`Tienda · ${c.snapshot.store??'Sin registrar'}`}</Text>
    <Accordion title="Antecedentes y condiciones">
    <View style={styles.gap}>
    <Text>Inicio registrado: {c.snapshot.started_on??'Pendiente'} · Duración: {c.snapshot.months===null?'Sin especificar':c.snapshot.months+' meses'}</Text><Text>Cubre: {c.snapshot.coverage??'Sin especificar'}</Text><Text>Exclusiones: {c.snapshot.exclusions??'Sin especificar'}</Text>
    </View>
    </Accordion>
    {c.resolution?<><Text variant="titleSmall">Resolución registrada</Text><Text>{c.resolution}</Text></>:null}
    {c.status==='received'?<ActionButton disabled={blocked} onPress={()=>void save(transition(c,'reviewing'))}>Pasar a revisión</ActionButton>:null}
    {['received','reviewing'].includes(c.status)&&owner?<ActionButton disabled={blocked} onPress={()=>{if(resolution.trim()&&selected?.id!==c.id){setDiscardResolution(c);return;}setSelected(c);setField('');setError('');}}>Registrar resolución</ActionButton>:null}
    </View>
   </Accordion>)}
   <Accordion title="Registrar una reclamación" titleNumberOfLines={0} expanded={registrationOpen} onPress={()=>setRegistrationOpen(v=>!v)}>
    <View style={styles.gap}>
    <InfoHint>Elige el concepto y describe la falla. La fecha por sí sola no decide si está cubierta.</InfoHint>
    {!resource.data.items.length?<Text>Registra primero el servicio o insumo correspondiente.</Text>:null}
    <View ref={itemHost} role="radiogroup" accessibilityLabel="Concepto de la reclamación" tabIndex={Platform.OS==='web'?-1:undefined} {...(Platform.OS==='web'?{'aria-invalid':field==='item_id','aria-describedby':field==='item_id'?itemFeedbackId:undefined}:{})}>{resource.data.items.map(i=><RadioItem key={i.id} label={i.name} accessibilityLabel={`Reclamar garantía de ${i.name}`} value={i.id} status={itemId===i.id?'checked':'unchecked'} disabled={blocked} onPress={()=>{setItemId(i.id);setCapturedItemName(i.name);if(field==='item_id'){setField('');setError('');}}}/>)}</View>
    {field==='item_id'?<HelperText nativeID={itemFeedbackId} type="error" accessibilityRole="alert">Elige el servicio o insumo de esta reclamación.</HelperText>:null}
    <FieldInput label="Falla reportada" multiline numberOfLines={4} maxLength={2000} value={problem} onChangeText={v=>{setProblem(v);if(field==='problem'){setField('');setError('');}}} disabled={blocked} validationAttempt={problemValidationAttempt} message={field==='problem'?error:undefined}/>
    <ActionButton mode="contained" disabled={blocked} loading={busy} onPress={()=>{if(!itemId){setField('item_id');setError('Elige el servicio o insumo de esta reclamación.');setItemValidationAttempt(value=>value+1);return;}if(!problem.trim()){setField('problem');setError('Describe la falla reportada.');setProblemValidationAttempt(value=>value+1);return;}saveWithFocus({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),action:'create',claim_id:null,item_id:itemId,expected_version:null,problem:problem.trim(),status:'received',resolution:null});}}>Guardar reclamación</ActionButton>
    </View>
   </Accordion>
  </>:null}
  {selected&&!pending?<View style={styles.gap}><Text variant="titleMedium">Resolver: {selected.snapshot.name}</Text><Text>Falla reportada: {selected.problem}</Text><FieldInput inputRef={resolutionInput} label="Evaluación y resolución" multiline numberOfLines={4} maxLength={2000} value={resolution} onChangeText={v=>{setResolution(v);if(field==='resolution'){setField('');setError('');}}} disabled={busy} validationAttempt={resolutionValidationAttempt} message={field==='resolution'?error:undefined}/>
   {!selectedCurrent?<Text>Consulta la versión actual y vuelve a elegir esta reclamación para continuar. Tu evaluación permanece aquí.</Text>:null}
   <ActionButton disabled={blocked||!selectedCurrent} onPress={()=>{if(!selectedCurrent)return;if(!resolution.trim()){setField('resolution');setError('Explica la evaluación y la solución o motivo.');setResolutionValidationAttempt(value=>value+1);return;}setDecision('resolved');}}>Cerrar como resuelta</ActionButton><ActionButton disabled={blocked||!selectedCurrent} onPress={()=>{if(!selectedCurrent)return;if(!resolution.trim()){setField('resolution');setError('Explica el motivo por el que no está cubierta.');setResolutionValidationAttempt(value=>value+1);return;}setDecision('rejected');}}>Cerrar como no cubierta</ActionButton><ActionButton disabled={busy} onPress={()=>{if(resolution.trim())setDiscardResolution('back');else setSelected(null);}}>Volver sin cerrar</ActionButton></View>:null}
  <Portal><Dialog visible={discardResolution!==null} onDismiss={()=>setDiscardResolution(null)}><Dialog.Title>Descartar evaluación sin guardar</Dialog.Title><Dialog.Content><Text>La evaluación escrita se perderá. Puedes volver para conservarla.</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setDiscardResolution(null)}>Conservar evaluación</ActionButton><ActionButton onPress={()=>{const target=discardResolution;setDiscardResolution(null);setResolution('');setSelected(target==='back'?null:target);setField('');setError('');}}>Descartar evaluación</ActionButton></Dialog.Actions></Dialog></Portal>
  <Portal><Dialog visible={!!decision} onDismiss={()=>{if(!busy)setDecision(null);}}><Dialog.Title>{decision==='rejected'?'Cerrar como no cubierta':'Cerrar como resuelta'}</Dialog.Title><Dialog.Content><Text variant="titleSmall">{selected?.snapshot.name}</Text><Text>Se conservará la evaluación y se cerrará esta reclamación como {decision==='resolved'?'resuelta':'no cubierta'}. No modifica pagos ni decide la garantía de la tienda.</Text>{!selectedCurrent?<Text>La reclamación se está actualizando o cambió. Vuelve a elegirla antes de continuar.</Text>:null}</Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDecision(null)}>Seguir evaluando</ActionButton><ActionButton disabled={blocked||!selectedCurrent} loading={busy} onPress={()=>{if(selected&&decision&&selectedCurrent&&!blocked)void save(transition(selected,decision));}}>{decision==='rejected'?'Cerrar como no cubierta':'Cerrar como resuelta'}</ActionButton></Dialog.Actions></Dialog></Portal>
 </View>;
}
