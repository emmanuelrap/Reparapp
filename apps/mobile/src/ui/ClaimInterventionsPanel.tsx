import {PendingTabWarning} from './PendingTabWarning';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {Platform,View} from 'react-native';import { Portal, Text } from 'react-native-paper';import {randomUUID} from 'expo-crypto';
import {ClaimInterventions,InterventionJournal,type InterventionRequest} from '../data/claim-interventions';
import type {WarrantyClaims,WarrantyClaim} from '../data/warranty-claims';import type {MessageScope} from '../data/customer-message';
import {ItemError} from '../domain/job-items';import {ActionButton,DataState} from './components';import {Section,styles,shortId} from './shared';import {useRemoteResource} from './useRemoteResource';
import {RecordRow} from './forms';import {InfoHint} from './secondary-feedback';import {useRefreshOnReveal} from './useRemoteResource';
import {focusSaveOutcome} from './save-feedback';
type Props={service:ClaimInterventions;journal:InterventionJournal;claims:WarrantyClaims;scope:MessageScope;onOpen:(jobId:string)=>void};
// This callback is an effect dependency: keep its identity stable across renders.
function interventionReadError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'Los trabajos relacionados aún no están disponibles. Contacta a soporte.':'No se pudieron consultar los trabajos relacionados.';}
export function ClaimInterventionsPanel(props:Props){
 const [open,setOpen]=useState(false),[visited,setVisited]=useState(false),headingId=useId();
 return <Section title="Trabajos relacionados por garantía" headingId={headingId}><ActionButton icon="link-variant" accessibilityLabel={open?'Ocultar trabajos relacionados':'Consultar trabajos relacionados'} accessibilityState={{expanded:open}} onPress={()=>{setVisited(true);setOpen(v=>!v);}}>{open?'Ocultar relacionados':'Ver trabajos relacionados'}</ActionButton>
 {visited?<View style={!open?{display:'none'}:undefined} accessibilityElementsHidden={!open} importantForAccessibility={open?'auto':'no-hide-descendants'}><Interventions {...props} visible={open} headingId={headingId}/></View>:null}</Section>;
}
function Interventions({service,journal,claims,scope,onOpen,visible,headingId}:Props&{visible:boolean;headingId:string}){
 const load=useCallback(async(signal:AbortSignal)=>{const [links,entries]=await Promise.all([service.read(scope,signal),claims.read(scope,signal)]);return {links,entries};},[service,claims,scope.actorId,scope.businessId,scope.jobId]);
 const resource=useRemoteResource(load,false,interventionReadError);
 const readState=useRef({loading:resource.loading,error:resource.error,data:resource.data});readState.current={loading:resource.loading,error:resource.error,data:resource.data};
 useRefreshOnReveal(visible,resource.retry);
 const [pending,setPending]=useState<InterventionRequest|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(''),[attempt,setAttempt]=useState(0);
 const [selected,setSelected]=useState<WarrantyClaim|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 const feedbackId=useId(),storageId=useId(),saveOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;saveOrigin.current=undefined;};},[]));
 useEffect(()=>{if(!visible||!routeActive.current){saveOrigin.current=undefined;return;}if(busy||saveOrigin.current===undefined)return;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web')focusSaveOutcome({pending:!!pending,error,storageError,feedbackId,storageId,headingId},origin,document);},[visible,busy,pending,error,storageError,feedbackId,storageId,headingId]);
 useEffect(()=>{let active=true;setReady(false);setStorageError('');void journal.read(scope).then(r=>{if(active){setPending(r);setReady(true);}}).catch(()=>{if(active)setStorageError('No se pudo recuperar el guardado pendiente. No se reemplazará por una vacía.');});return()=>{active=false;};},[journal,scope.actorId,scope.businessId,scope.jobId,attempt]);
 const save=async(input:InterventionRequest)=>{
  if(lock.current||!ready||storageError||(!pending&&(readState.current.loading||!!readState.current.error||!readState.current.data)))return;const startingRead=readState.current.data;lock.current=true;setBusy(true);setError('');const request=pending??input;
  try{try{await journal.save(scope,request);}catch(preparationError){let recovered:InterventionRequest|null=null;try{recovered=await journal.read(scope);}catch{}setPending(recovered??request);throw preparationError;}setPending(request);if(!pending&&(readState.current.loading||!!readState.current.error||readState.current.data!==startingRead)){setError('La información cambió o se está actualizando. La solicitud no se envió; consulta los datos y vuelve a intentarlo con los mismos datos.');return;}await service.create(scope,request);try{await journal.clear(scope,request.operation_key);}catch{setReady(false);setSelected(null);setStorageError('El trabajo relacionado se creó, pero no se pudo confirmar el guardado pendiente. Vuelve a consultar.');resource.retry();return;}setPending(null);setSelected(null);resource.retry();}
  catch(e){const code=e instanceof ItemError?e.code:'',uncertain=code==='VALIDATION_ERROR'&&!!pending;
   if(!uncertain&&['VALIDATION_ERROR','VERSION_CONFLICT','INVALID_TRANSITION','REFERENCE_UNAVAILABLE','INTERVENTION_EXISTS'].includes(code)){
    try{await journal.clear(scope,request.operation_key);setPending(null);setSelected(null);resource.retry();}catch{setStorageError('No se pudo confirmar el almacenamiento. Conserva los datos y reintenta.');}
   }
   setError(uncertain?'No se confirmó el intento anterior. Consérvalo y contacta a soporte antes de crear otro trabajo.':code==='ACCESS_DENIED'&&pending?'No se confirmó el intento anterior. Vuelve a la cuenta original con acceso activo y vuelve a intentarlo con los mismos datos.':code==='SESSION_CHANGED'?'La sesión cambió y no se confirmó la creación. Vuelve a la cuenta original y vuelve a intentarlo con los mismos datos para evitar duplicados.':code==='SETUP_REQUIRED'?'La creación de trabajos relacionados aún no está disponible. Si tienes un guardado pendiente, consérvalo y contacta a soporte.':code==='INTERVENTION_EXISTS'?'Esta reclamación ya tiene un trabajo relacionado. Consulta el enlace actualizado.':code==='VERSION_CONFLICT'||code==='INVALID_TRANSITION'?'La reclamación cambió. Consulta su estado actual antes de continuar.':code==='ACCESS_DENIED'?'Tu acceso no permite crear este trabajo. Actualiza los accesos.':'No se confirmó la creación. Vuelve a intentarlo con los mismos datos para evitar duplicados.');
  }finally{lock.current=false;setBusy(false);}
 };
 const retryWithFocus=()=>{if(!pending||lock.current||!ready||storageError)return;if(Platform.OS==='web')saveOrigin.current=document.activeElement;void save(pending);};
 const blocked=busy||!!pending||!ready||!!storageError;
 const selectedCurrent=!!selected&&!resource.loading&&!resource.error&&!!resource.data?.entries.some(c=>c.id===selected.id&&c.version===selected.version&&['received','reviewing'].includes(c.status))&&!resource.data?.links.some(l=>l.claim_id===selected.id);
 return <View style={styles.gap}>
  <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  {storageError?<View nativeID={storageId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><Text accessibilityRole="alert">{storageError}</Text><ActionButton disabled={busy} onPress={()=>setAttempt(n=>n+1)}>Recuperar guardado pendiente</ActionButton></View>:null}
  <View nativeID={feedbackId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={error}/></View>
  {pending?<><Text>Guardado pendiente. Reintenta los mismos datos para evitar duplicados.</Text><PendingTabWarning/><ActionButton mode="contained" disabled={busy||!!storageError} loading={busy} onPress={retryWithFocus}>Reintentar creación</ActionButton></>:null}
  {!resource.loading&&!resource.error&&resource.data?<>
   {resource.data.links.map(link=><ActionButton key={link.claim_id} disabled={busy} icon="open-in-new" accessibilityLabel={`${link.source_job_id===scope.jobId?'Abrir intervención':'Abrir trabajo original'} · ${shortId(link.source_job_id===scope.jobId?link.job_id:link.source_job_id)}`} onPress={()=>onOpen(link.source_job_id===scope.jobId?link.job_id:link.source_job_id)}>{link.source_job_id===scope.jobId?'Abrir intervención':'Abrir trabajo original'} · {shortId(link.source_job_id===scope.jobId?link.job_id:link.source_job_id)}</ActionButton>)}
   {!resource.data.links.length?<Text>No hay trabajos relacionados.</Text>:null}
   {resource.data.entries.filter(c=>['received','reviewing'].includes(c.status)&&!resource.data!.links.some(l=>l.claim_id===c.id)).map(c=><RecordRow key={c.id} title={c.snapshot.name}><Text>{c.problem}</Text><ActionButton accessibilityLabel={`Crear intervención para ${c.snapshot.name}`} disabled={blocked} onPress={()=>setSelected(c)}>Crear intervención</ActionButton></RecordRow>)}
   <InfoHint>Una intervención conserva el cliente y equipo. Servicios, insumos, pagos y decisión de cobertura se registran por separado.</InfoHint>
  </>:null}
  <Portal><Dialog visible={!!selected&&!pending} onDismiss={()=>{if(!busy)setSelected(null);}}><Dialog.Title>Crear trabajo relacionado</Dialog.Title><Dialog.Content><Text variant="titleSmall">{selected?.snapshot.name}</Text><Text>Falla reportada: {selected?.problem}</Text><Text>Se creará un trabajo recibido para atender esta falla. No reabre el original, no copia cargos y no aprueba cobertura ni gratuidad.</Text>{!selectedCurrent?<Text>La información se está actualizando o cambió. Vuelve a elegir la reclamación antes de continuar.</Text>:null}</Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setSelected(null)}>Volver sin crear</ActionButton><ActionButton disabled={blocked||!selectedCurrent} loading={busy} onPress={()=>{if(selected&&selectedCurrent&&!blocked)void save({business_id:scope.businessId,job_id:scope.jobId,claim_id:selected.id,expected_version:selected.version,operation_key:randomUUID()});}}>Crear intervención</ActionButton></Dialog.Actions></Dialog></Portal>
 </View>;
}
