import {PendingTabWarning} from './PendingTabWarning';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {longTextWrap} from './text-wrap';
import {RadioItem} from './RadioItem';
import { WorkFormActions } from './work-surfaces';
import { CheckItem } from './CheckItem';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {Platform,View} from 'react-native';
import {  Portal,  Text } from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import {JobEstimates,EstimateJournal,estimateEligible,estimateMoney,estimateStatuses,estimateChannels,estimateText,type EstimateRequest,type JobEstimate} from '../data/job-estimates';
import {ItemError} from '../domain/job-items';
import type {MessageScope} from '../data/customer-message';
import type {WorkshopReader} from '../data/workshop-read';
import {ActionButton,DataState,workshopDate} from './components';
import {StateLabel} from './secondary-feedback';
import {Section,styles} from './shared';
import {OptionalNote} from './OptionalNote';
import {ReceptionServices} from './ReceptionServices';
import {requestedServicesFromFields,type RequestedServiceFields} from '../domain/reception-services';
import {DomainError} from '../domain/types';
import {useRemoteResource} from './useRemoteResource';
import {JobDocumentButton} from './JobDocumentButton';
import {focusAttentionFeedback} from './attention-feedback';
import {focusSaveOutcome} from './save-feedback';
type Props={service:JobEstimates;journal:EstimateJournal;reader:WorkshopReader;scope:MessageScope;workshop:string;owner:boolean;closed:boolean;jobVersion:number;timezone:string;onSaved:()=>void};
function readError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'Los presupuestos aún no están disponibles. Contacta a soporte.':'No se pudieron consultar los presupuestos.';}
export function JobEstimatesPanel(props:Props){
 const [open,setOpen]=useState(false),[visited,setVisited]=useState(false);
 const headingId=useId();
 return <Section title="Presupuesto y autorización" headingId={headingId}><ActionButton icon="file-document-outline" onPress={()=>{setVisited(true);setOpen(v=>!v);}} accessibilityState={{expanded:open}}>{open?'Ocultar presupuestos':!props.owner||props.closed?'Consultar presupuestos':'Consultar o crear presupuesto'}</ActionButton>
  {visited?<View style={[styles.gap,!open&&{display:'none'}]} accessibilityElementsHidden={!open} importantForAccessibility={open?'auto':'no-hide-descendants'}><Estimates {...props} headingId={headingId} visible={open}/></View>:null}
 </Section>;
}
function Estimates({service,journal,reader,scope,workshop,owner,closed,jobVersion,timezone,onSaved,headingId,visible}:Props&{headingId:string;visible:boolean}){
 const load=useCallback(async(signal:AbortSignal)=>({entries:await service.read(scope,signal),items:await reader.jobItems(scope.actorId,scope.businessId,scope.jobId,signal),templates:await reader.serviceTemplates(scope.actorId,scope.businessId,signal)}),[service,reader,scope.actorId,scope.businessId,scope.jobId,jobVersion]);
 const resource=useRemoteResource(load,false,readError);
 const [pending,setPending]=useState<EstimateRequest|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(''),[attempt,setAttempt]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [creating,setCreating]=useState(false),[selected,setSelected]=useState<string[]>([]),[decision,setDecision]=useState<EstimateRequest['status']>(null),[channel,setChannel]=useState<keyof typeof estimateChannels>('in_person'),[note,setNote]=useState(''),[showText,setShowText]=useState<string|null>(null);
 const lock=useRef(false),preparationStarted=useRef(false),refreshAfterRecovery=useRef(false),decisionTarget=useRef<{estimateId:string;jobVersion:number}|null>(null);
 const [serviceFields,setServiceFields]=useState<RequestedServiceFields[]>([]),[adding,setAdding]=useState(false),[serviceError,setServiceError]=useState('');
 const [unconfirmedServices,setUnconfirmedServices]=useState<RequestedServiceFields[]|null>(null);
 const detachedCopy=!!unconfirmedServices&&unconfirmedServices!==serviceFields;
 const copyText=unconfirmedServices?(unconfirmedServices.length?unconfirmedServices.map((f,i)=>[`Servicio ${i+1}: ${f.name||'Sin nombre'}`,f.templateId?'Origen: catálogo':'Origen: personalizado',f.description?`Descripción: ${f.description}`:'',f.price?`Precio (MXN): ${f.price}`:'',f.warrantyMonths!==null?`Garantía (meses): ${f.warrantyMonths}`:'',f.coverage?`Cobertura: ${f.coverage}`:'',f.exclusions?`Exclusiones: ${f.exclusions}`:''].filter(Boolean).join('\n')).join('\n\n'):'Lista de servicios vacía'):undefined;
 useDetailCopyRegistration(!!copyText,copyText);
 const [serviceWriteError,setServiceWriteError]=useState(''),[serviceSaving,setServiceSaving]=useState(false);
 const serviceEpoch=useRef(0),serviceSequence=useRef(0);
 const recoveryId=useId(),recoveryOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false),[recoveryResult,setRecoveryResult]=useState(0);
 const pendingFeedbackId=useId(),saveOrigin=useRef<Element|null|undefined>(undefined);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;recoveryOrigin.current=undefined;saveOrigin.current=undefined;};},[]));
 useEffect(()=>{if(!visible)recoveryOrigin.current=undefined;},[visible]);
 useEffect(()=>{if(!visible||!routeActive.current){saveOrigin.current=undefined;return;}if(busy||saveOrigin.current===undefined)return;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web')focusSaveOutcome({pending:!!pending,error,storageError,feedbackId:pendingFeedbackId,storageId:recoveryId,headingId},origin,document);},[visible,busy,pending,error,storageError,pendingFeedbackId,headingId,recoveryId]);
 useEffect(()=>{const origin=recoveryOrigin.current;if(origin===undefined||!ready&&!storageError)return;recoveryOrigin.current=undefined;if(Platform.OS==='web'&&visible&&routeActive.current)focusAttentionFeedback(document.getElementById(storageError?recoveryId:headingId),origin,document);},[recoveryResult,ready,storageError,visible,headingId,recoveryId]);
 useEffect(()=>{let active=true;++serviceEpoch.current;setServiceWriteError('');setServiceSaving(false);setReady(false);setStorageError('');void Promise.all([journal.read(scope),journal.readServices(scope)]).then(([r,fields])=>{if(active){setPending(r);setServiceFields(fields);setAdding(fields.length>0);setReady(true);if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}setRecoveryResult(n=>n+1);}}).catch(()=>{if(active){setStorageError('No se pudo recuperar el guardado pendiente o el borrador. No se sustituirá por una vacía.');setRecoveryResult(n=>n+1);}});return()=>{active=false;++serviceEpoch.current;};},[journal,scope.actorId,scope.businessId,scope.jobId,attempt]);
 const persistServices=(fields:RequestedServiceFields[])=>{
  if(detachedCopy)return;const epoch=serviceEpoch.current,sequence=++serviceSequence.current;setUnconfirmedServices(fields);setServiceWriteError('');setServiceSaving(true);
  void Promise.resolve().then(()=>journal.saveServices(scope,fields)).then(()=>{if(epoch===serviceEpoch.current&&sequence===serviceSequence.current){setUnconfirmedServices(null);setServiceSaving(false);}}).catch(()=>{if(epoch===serviceEpoch.current&&sequence===serviceSequence.current){setServiceSaving(false);setServiceWriteError('No se pudo guardar el borrador en este dispositivo. Reintenta sin salir para conservar los cambios.');}});
 };
 const save=async(input:EstimateRequest)=>{
  if(lock.current||!ready||storageError)return;if(!pending&&(!owner||closed||resource.loading||resource.error||!resource.data)){setDecision(null);setError(!owner?'Solo el propietario puede registrar presupuestos y respuestas.':closed?'Este trabajo está cerrado; solo puedes consultar sus presupuestos.':'Actualiza los presupuestos antes de guardar.');return;}lock.current=true;setBusy(true);setError('');const request=pending??input;let confirmed=false;
  try{try{await journal.save(scope,request);}catch(preparationError){
   let recovered:EstimateRequest|null=null;try{recovered=await journal.read(scope);}catch{}
   setPending(recovered??request);throw preparationError;
  }setPending(request);await service.write(scope,request);confirmed=true;if(request.action==='add_services')await journal.clearServices(scope,request.operation_key);await journal.clear(scope,request.operation_key);setPending(null);setCreating(false);preparationStarted.current=false;setDecision(null);setNote('');setSelected([]);if(request.action==='add_services'){setServiceFields([]);setAdding(false);}resource.retry();onSaved();}
  catch(e){const code=e instanceof ItemError?e.code:'',uncertain=code==='VALIDATION_ERROR'&&!!pending;if(confirmed&&code==='STORAGE_ERROR'){setDecision(null);setReady(false);setStorageError('La operación se confirmó, pero no se pudo comprobar el borrador. Vuelve a consultar.');refreshAfterRecovery.current=true;resource.retry();return;}
   if(!uncertain&&['VALIDATION_ERROR','VERSION_CONFLICT','JOB_CLOSED','INVALID_ESTIMATE_ITEM','REFERENCE_UNAVAILABLE','LIMIT_REACHED'].includes(code)){
    try{await journal.clear(scope,request.operation_key);setPending(null);resource.retry();onSaved();}catch{setStorageError('No se pudo actualizar el guardado pendiente. Reintenta su recuperación.');}
   }
   setError(uncertain?'No se confirmó el intento anterior. Consérvalo y contacta a soporte antes de registrar otro presupuesto.':code==='ACCESS_DENIED'&&pending?'No se confirmó el intento anterior. Vuelve a la cuenta original con acceso activo y vuelve a intentarlo con los mismos datos.':code==='SESSION_CHANGED'?'La sesión cambió y no se confirmó el guardado. Vuelve a la cuenta original y vuelve a intentarlo con los mismos datos para evitar duplicados.':code==='SETUP_REQUIRED'?'Los presupuestos aún no están disponibles. Si tienes un guardado pendiente, consérvalo y contacta a soporte.':code==='VERSION_CONFLICT'?'El trabajo, los conceptos o la respuesta cambiaron. Actualiza y revisa la nueva versión.':code==='JOB_CLOSED'?'Este trabajo está cerrado; solo puedes consultar sus presupuestos.':code==='INVALID_ESTIMATE_ITEM'?'Selecciona conceptos pendientes y con precio definido.':code==='LIMIT_REACHED'?'Este trabajo alcanzó el límite de versiones. Conserva su historial.':code==='ACCESS_DENIED'?'Solo el propietario con acceso activo puede registrar presupuestos y respuestas.':'No se confirmó el guardado. Vuelve a intentarlo con los mismos datos para evitar duplicados.');
  }finally{lock.current=false;setBusy(false);}
 };
 const saveWithFocus=(request:EstimateRequest)=>{if(lock.current||!ready||storageError)return;if(Platform.OS==='web')saveOrigin.current=document.activeElement;void save(request);};
 const captureBlocked=busy||!!pending||!ready||!!storageError||!!serviceWriteError||detachedCopy||resource.loading||!!resource.error||!owner||closed;
 const blocked=captureBlocked||serviceSaving;
 const entries=resource.data?.entries??[],latest=entries[0],items=resource.data?.items.filter(estimateEligible)??[];
 const decisionCurrent=!!decision&&!!latest&&!latest.response&&decisionTarget.current?.estimateId===latest.id&&decisionTarget.current.jobVersion===jobVersion;
 useEffect(()=>{if(decision&&(closed||!owner||!decisionCurrent)){decisionTarget.current=null;setDecision(null);setNote('');setChannel('in_person');if(!pending&&!busy)setError('La respuesta sin guardar se descartó porque la información dejó de estar vigente. Revisa el presupuesto antes de continuar.');}},[closed,owner,decision,decisionCurrent,pending,busy]);
 const base=():EstimateRequest=>({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),expected_job_version:jobVersion,action:'issue',services:null,lines:null,estimate_id:null,status:null,channel:null,note:null});
 const issue=()=>{const lines=items.filter(i=>selected.includes(i.id)).map(i=>({item_id:i.id,item_version:i.item_version??1}));if(!lines.length||lines.length>100){setError('Selecciona entre 1 y 100 conceptos pendientes con precio.');return;}saveWithFocus({...base(),lines});};
 const card=(e:JobEstimate)=><View key={e.id} style={styles.gap}>
  <Text variant="titleMedium">Versión {e.revision} · {estimateMoney(e.total_cents)}</Text><StateLabel label={estimateStatuses[e.response?.status??'pending']} icon="file-document-outline" />
  <Text variant="bodySmall">{workshopDate(e.created_at,timezone)}</Text>
  {e.lines.map(l=><Text key={l.item_id}>{l.name} · {l.quantity_milli/1000} {l.unit} · {estimateMoney(l.line_total_cents)}</Text>)}
  {!e.matches_current?<Text>Los conceptos actuales difieren de esta copia. No extiendas esta autorización a los cambios.</Text>:null}
  {e.response?<Text>Respuesta registrada por el negocio · {estimateChannels[e.response.channel]} · {workshopDate(e.response.recorded_at,timezone)}{e.response.note?' · '+e.response.note:''}</Text>:null}
  <ActionButton onPress={()=>setShowText(showText===e.id?null:e.id)}>Texto para el cliente</ActionButton>{showText===e.id?<Text selectable>{estimateText(e)}</Text>:null}
  <JobDocumentButton reader={reader} service={service} scope={scope} workshop={workshop} kind="presupuesto" estimateId={e.id}/>
 </View>;
 return <View style={styles.gap}>
  <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  {detachedCopy?<View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes copiarla antes de descartarla para continuar.</Text><Text selectable style={longTextWrap}>{copyText}</Text><DiscardUnsavedCopyButton focusReturnId={headingId} onDiscard={()=>setUnconfirmedServices(null)}/></View>:null}
  <View nativeID={recoveryId} {...(Platform.OS==='web'?{tabIndex:-1}:{})} style={!storageError?{display:'none'}:undefined}>{storageError?<><Text accessibilityRole="alert">{storageError}</Text><ActionButton onPress={()=>{if(Platform.OS==='web')recoveryOrigin.current=document.activeElement;setAttempt(n=>n+1);}} disabled={busy}>Recuperar guardado pendiente</ActionButton></>:null}</View>
  {serviceWriteError?<><Text accessibilityRole="alert">{serviceWriteError}</Text><ActionButton onPress={()=>persistServices(serviceFields)} disabled={busy||serviceSaving||detachedCopy}>Reintentar guardado del borrador</ActionButton></>:null}
  <View nativeID={pendingFeedbackId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={error}/></View>
  {busy&&!pending?<Text accessibilityLiveRegion="polite">Preparando guardado…</Text>:null}
  {pending&&ready&&!storageError?<><Text>Hay un intento pendiente. Reintenta los mismos datos para evitar duplicados.</Text><PendingTabWarning/><ActionButton loading={busy} disabled={!ready||!!storageError} onPress={()=>saveWithFocus(pending)}>Reintentar guardado</ActionButton></>:null}
  {resource.data&&!resource.loading&&!resource.error?<>
   {!entries.length?<Text variant="bodySmall">Aún no hay presupuestos. No se deduce la aceptación de un pago o del estado del trabajo.</Text>:null}
   {latest?card(latest):null}
   {!owner?<Text>Solo el propietario registra el presupuesto y la respuesta del cliente.</Text>:closed?<Text>Trabajo cerrado: historial de consulta.</Text>:<>
    <ActionButton disabled={blocked} onPress={()=>setAdding(!adding)}>{adding?'Ocultar borrador de servicios':'Agregar servicios por realizar'}</ActionButton>
    {adding?<><Text>Ocultar el borrador no lo descarta. Si no se puede guardar en este dispositivo, verás un aviso.</Text><ReceptionServices title="Servicios por realizar" values={serviceFields} onChange={fields=>{setServiceFields(fields);persistServices(fields);}} uuid={randomUUID} disabled={captureBlocked} errorField={serviceError} catalog={{templates:resource.data.templates,loading:false,error:'',retry:resource.retry}}/>
      <ActionButton mode="contained" disabled={blocked||!serviceFields.length} onPress={()=>{setServiceError('');try{const services=requestedServicesFromFields(serviceFields);saveWithFocus({...base(),action:'add_services',services});}catch(e){setServiceError(e instanceof DomainError?e.field??'requested_services':'requested_services');}}}>Guardar servicios solicitados</ActionButton>
    </>:null}
    <ActionButton mode="outlined" disabled={blocked} onPress={()=>{if(!preparationStarted.current){setSelected(items.slice(0,100).map(i=>i.id));preparationStarted.current=true;}setCreating(!creating);}}>{creating?'Ocultar preparación':latest?'Preparar nueva versión':'Preparar presupuesto'}</ActionButton>
    {creating?<>
     {!items.length?<Text>No hay conceptos pendientes con precio. Agrega servicios por realizar o insumos todavía no usados; los servicios ya realizados no se presupuestan.</Text>:items.map(i=><CheckItem key={i.id} label={`${i.name} · ${estimateMoney(Math.round(i.quantity_milli*i.unit_price_cents!/1000))}`} status={selected.includes(i.id)?'checked':'unchecked'} disabled={blocked} onPress={()=>setSelected(ids=>ids.includes(i.id)?ids.filter(id=>id!==i.id):[...ids,i.id])}/>)}
     <Text>Se conserva una copia de estos conceptos. No registra ejecución ni pagos.</Text>
     {items.length>100?<Text>Máximo 100 conceptos por versión. Revisa la selección antes de guardar.</Text>:null}
     {items.length>0&&!selected.length?<Text>Selecciona al menos un concepto para guardar el presupuesto.</Text>:null}
     <WorkFormActions embedded>
       <ActionButton mode="contained" disabled={blocked||!selected.length} onPress={issue}>Guardar versión pendiente</ActionButton>
     </WorkFormActions>
    </>:null}
    {latest&&!latest.response?<><Text>Registrar la respuesta que dio el cliente:</Text>{(['accepted','rejected','changes_requested'] as const).map(state=><ActionButton key={state} disabled={blocked} onPress={()=>{decisionTarget.current={estimateId:latest.id,jobVersion};setDecision(state);}}>{estimateStatuses[state]}</ActionButton>)}</>:null}
   </>}
   {entries.length>1?<Section title="Versiones anteriores">{entries.slice(1).map(card)}</Section>:null}
  </>:null}
  <Portal><Dialog visible={decisionCurrent&&!pending&&owner&&!closed} onDismiss={()=>{if(!busy)setDecision(null);}}><Dialog.Title>Registrar respuesta del cliente</Dialog.Title><Dialog.Content>
   <Text>{decision?estimateStatuses[decision]:''} · Versión {latest?.revision}</Text>
   <Text>No es una firma digital. Registra únicamente la respuesta que recibiste.</Text>
   <View role="radiogroup" accessibilityLabel="Canal de respuesta">{Object.entries(estimateChannels).map(([v,label])=><RadioItem key={v} label={label} value={v} status={channel===v?'checked':'unchecked'} disabled={busy} onPress={()=>setChannel(v as keyof typeof estimateChannels)}/>)}</View>
   <OptionalNote label="Detalle de la respuesta (opcional)" maxLength={500} value={note} onChange={setNote} disabled={busy}/>
  </Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDecision(null)}>Volver</ActionButton><ActionButton disabled={blocked} loading={busy} onPress={()=>{if(latest&&decision&&decisionCurrent)void save({...base(),action:'respond',estimate_id:latest.id,status:decision,channel,note:note.trim()||null});}}>Guardar respuesta</ActionButton></Dialog.Actions></Dialog></Portal>
 </View>;
}
