import {WorkMasthead} from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import { List, Portal, Text } from 'react-native-paper';
import { Platform,View } from 'react-native';
import { FieldFeedback as HelperText, FieldInput, RecordRow } from './forms';
import { SectionHeading } from './workspace';
import { useRouteHeading } from './useRouteHeading';
import { StateLabel, InfoHint } from './secondary-feedback';
import {randomUUID} from 'expo-crypto';
import type {BusinessLocations} from '../data/business-locations';
import type {SetupJournal} from '../data/business-setup';
import {locationError,lifecycleError,locationReadError,lifecycleReadError,normalizeLocationRequest,type LocationRequest,type LocationResult,type LocationRow,type LifecycleRow} from '../domain/business-locations';
import type {TeamScope} from '../domain/worker-team';
import type {RepairSector} from '../domain/repair-sectors';
import {ItemError} from '../domain/job-items';
import {ActionButton,DataState,workshopDate} from './components';
import {Page,Section,styles} from './shared';
import {RepairSectorPicker} from './RepairSectorPicker';
import {TimezonePicker} from './TimezonePicker';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
import {workerCapacityLabel} from './location-capacity-copy';
import {focusSaveOutcome} from './save-feedback';
import {KeptLocationsPanel} from './KeptLocationsPanel';

// Operational mobile/web form: variance 2, motion 1, density 5; existing Paper controls.
export function BusinessLocationsScreen({service,journal,scope,timezone,sector,onAccessChanged,onOpenSubscription}:{service:BusinessLocations;journal:SetupJournal<LocationRequest>;scope:TeamScope;timezone:string;sector:RepairSector;onAccessChanged:()=>void;onOpenSubscription:()=>void}){
 const headingId=useRouteHeading(),lifecycleHeadingId=useId();
 const load=useCallback(async(signal:AbortSignal)=>{const [snapshot,pending]=await Promise.all([service.read(scope,signal),journal.read(scope.actorId,scope.businessId)]);return {snapshot,pending};},[service,journal,scope.actorId,scope.businessId]);
 const resource=useRemoteResource(load,false,locationReadError);useRefreshOnFocus(resource.retry);
 const loadLifecycle=useCallback((signal:AbortSignal)=>service.lifecycle(scope,signal),[service,scope.actorId,scope.businessId]);
 const lifecycle=useRemoteResource(loadLifecycle,false,lifecycleReadError);useRefreshOnFocus(lifecycle.retry);
 const readState=useRef(resource),lifecycleReadState=useRef(lifecycle);readState.current=resource;lifecycleReadState.current=lifecycle;
 const confirmRead=useRef<typeof resource.data>(undefined),lifecycleConfirmRead=useRef<{main:typeof resource.data;lifecycle:typeof lifecycle.data}|null>(null);
 const [lifecycleConfirm,setLifecycleConfirm]=useState<{row:LifecycleRow;action:'close'|'reopen'}|null>(null);
 const [name,setName]=useState(''),[zone,setZone]=useState(timezone),[kind,setKind]=useState<RepairSector>(sector),[pending,setPending]=useState<LocationRequest|null|undefined>(),[receipt,setReceipt]=useState<LocationResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[confirm,setConfirm]=useState<LocationRow|null>(null),[release,setRelease]=useState(false);
 const guard=useRef(false),alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const [createOpen,setCreateOpen]=useState(false);
 const [validationAttempt,setValidationAttempt]=useState(0);
 const feedbackId=useId(),saveOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;saveOrigin.current=undefined;};},[]));
 const intention=pending===undefined?resource.data?.pending??null:pending;
 const snapshot=resource.data?.snapshot,plan=snapshot?.subscription;
 const active=!!plan&&!!snapshot&&Date.parse(plan.period_end)>Date.parse(snapshot.server_now);
 const reason=!plan?'Activa una suscripción para agregar locales.':!active?'Renueva tu suscripción para agregar locales.':snapshot!.used_locations>=plan.max_locations?'Ya utilizas todos los locales incluidos en tu plan.':'';
 const locked=busy||!!intention;
 useEffect(()=>{if(!routeActive.current){saveOrigin.current=undefined;return;}if(busy||saveOrigin.current===undefined)return;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web')focusSaveOutcome({pending:!!intention,error,storageError:'',generalError:!!error,feedbackId,storageId:feedbackId,headingId},origin,document);},[busy,intention,error,feedbackId,headingId]);
 const confirmStale=!!confirm&&confirmRead.current!==resource.data;
 const lifecycleConfirmStale=!!lifecycleConfirm&&(lifecycleConfirmRead.current?.main!==resource.data||lifecycleConfirmRead.current?.lifecycle!==lifecycle.data);
 const save=async(request?:LocationRequest)=>{
  if(guard.current||!snapshot||resource.loading||resource.error)return;guard.current=true;setBusy(true);setError('');setField('');setConfirm(null);setLifecycleConfirm(null);
  const startingRead=readState.current,startingLifecycle=lifecycleReadState.current;
  let r=intention??request,confirmed=!!receipt;
  try{
   if(!r)r=normalizeLocationRequest({business_id:scope.businessId,operation_key:randomUUID(),action:'create',name,timezone:zone,sector:kind});
   if(!receipt){
    try{await journal.write(scope.actorId,r,scope.businessId);}catch(preparationError){
     // A failed acknowledgement can still have persisted an intent; recover it before another request.
     let recovered:LocationRequest|null=null;try{recovered=await journal.read(scope.actorId,scope.businessId);}catch{}
     if(alive.current)setPending(recovered??r);throw preparationError;
    }
    if(alive.current)setPending(r);
    const currentRead=readState.current,currentLifecycle=lifecycleReadState.current;
    if(!intention&&(currentRead.loading||currentRead.error||currentRead.data!==startingRead.data||((r.action==='close'||r.action==='reopen')&&(startingLifecycle.loading||startingLifecycle.error||currentLifecycle.loading||currentLifecycle.error||currentLifecycle.data!==startingLifecycle.data)))){
     if(alive.current)setError('La información de locales cambió o se está consultando. Esta solicitud no se envió; vuelve a consultar antes de reintentar.');return;
    }
    const result=await service.write(scope,r);confirmed=true;if(alive.current)setReceipt(result);
   }
   await journal.clear(scope.actorId,r.operation_key,scope.businessId);if(alive.current){setPending(null);resource.retry();lifecycle.retry();}
  }catch(e){if(alive.current){if(confirmed)setError('El local ya se confirmó, pero falta completar la confirmación local. Vuelve a intentarlo.');else if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&!r){setField(e.field??'name');setValidationAttempt(v=>v+1);setCreateOpen(true);}else setError(locationError(e));}}
  finally{guard.current=false;if(alive.current)setBusy(false);}
 };
 const clear=async()=>{
  if(guard.current||!intention)return;guard.current=true;setBusy(true);setError('');
  try{await journal.clear(scope.actorId,intention.operation_key,scope.businessId);if(alive.current){setPending(null);setRelease(false);resource.retry();lifecycle.retry();}}catch(e){if(alive.current){setRelease(false);setError(locationError(e));}}finally{guard.current=false;if(alive.current)setBusy(false);}
 };
 return <Page>
  <WorkMasthead label="ADMINISTRACIÓN"><SectionHeading title="Mis locales" headingId={headingId} subtitle="Una suscripción; cada local conserva sus datos y equipo." prominent /></WorkMasthead>
  <AttentionReadState headingId={headingId} loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  <View nativeID={feedbackId} accessibilityLabel={error||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>{error?<DataState error={error}/>:null}</View>
  {receipt?<Section title="Local confirmado"><Text accessibilityLiveRegion="polite">{receipt.action==='create'?'El local se creó y tu acceso como propietario quedó registrado.':receipt.action==='link'?'El local quedó vinculado a esta suscripción; sus datos no se mezclaron.':receipt.action==='close'?'Cierre confirmado. Se liberó el lugar sin borrar registros; el equipo quedó sin acceso.':'Reapertura confirmada. Se conservan los registros y solo se recupera el acceso del propietario; invita nuevamente a los trabajadores.'}</Text>{intention?<>{resource.loading?<Text>Estamos actualizando los locales. Espera para finalizar la confirmación.</Text>:null}<ActionButton loading={busy} disabled={resource.loading||!!resource.error||!snapshot} onPress={()=>{if(Platform.OS==='web')saveOrigin.current=document.activeElement;void save();}}>Finalizar confirmación</ActionButton></>:<ActionButton mode="contained" onPress={onAccessChanged}>Actualizar y elegir local</ActionButton>}</Section>:null}
  {snapshot?<>
   {!receipt?<Section title="Capacidad del plan" tone="summary">
    {plan?<><Text>{plan.plan_code==='personal'?'Personal':plan.plan_code==='business'?'Negocio':plan.plan_code==='locations'?`Plan de ${plan.max_locations} ${plan.max_locations===1?'taller':'talleres'}`:'Enterprise'} · {active?'Vigente':'Vencido'}</Text><Text>{snapshot.used_locations} de {plan.max_locations} {plan.max_locations===1?'local':'locales'} · {Math.max(0,plan.max_locations-snapshot.used_locations)} {plan.max_locations-snapshot.used_locations===1?'disponible':'disponibles'}</Text><Text>{plan.max_workers_per_location===0?'El plan no incluye lugares para trabajadores; el propietario no ocupa lugar.':<>Hasta {plan.max_workers_per_location} {plan.max_workers_per_location===1?'trabajador activo':'trabajadores activos'} por local, además del propietario.</>}</Text><Text>Vigencia hasta {workshopDate(plan.period_end,timezone)}</Text></>:<Text variant="bodyMedium">Sin suscripción asignada. Tus accesos actuales se conservan.</Text>}
    <ActionButton icon="credit-card-outline" onPress={onOpenSubscription}>Ver suscripción</ActionButton>
   </Section>:null}
   {!receipt&&plan&&snapshot.used_locations>plan.max_locations?<KeptLocationsPanel key={snapshot.used_locations+':'+plan.max_locations} service={service} scope={scope}/>:null}
   {!receipt?<>
    {intention?<Section title="Guardado pendiente"><Text>Conservamos la solicitud de {intention.action==='create'?'creación':intention.action==='link'?'vinculación':intention.action==='close'?'cierre':'reapertura'}. Al comprobar, se usan los mismos datos para evitar duplicados.</Text><PendingTabWarning/>{intention.action==='create'?<Text>{intention.name} · {intention.timezone}</Text>:null}{resource.loading?<Text>Estamos actualizando los locales. Espera para comprobar el intento.</Text>:null}<ActionButton mode="contained" loading={busy} disabled={resource.loading||!!resource.error} onPress={()=>{if(Platform.OS==='web')saveOrigin.current=document.activeElement;void save();}}>Comprobar local pendiente</ActionButton><ActionButton disabled={busy} onPress={()=>setRelease(true)}>Liberar intento local</ActionButton></Section>:null}
    <Section title="Crear local"><Accordion title={field&&!createOpen?'Registrar un nuevo local · Revisa los datos':'Registrar un nuevo local'} left={p=><List.Icon {...p} icon="store-plus-outline"/>} titleNumberOfLines={0} expanded={createOpen} onPress={()=>setCreateOpen(v=>!v)}><View style={styles.gap}>
     <FieldInput label="Nombre del local *" accessibilityLabel="Nombre del local" validationAttempt={validationAttempt} maxLength={200} value={name} onChangeText={v=>{setName(v);setField('');}} editable={!locked} message={field==='name'?'Escribe entre 1 y 200 caracteres.':undefined}/>
     <RepairSectorPicker value={kind} onChange={setKind} locked={locked}/>{field==='sector'?<HelperText type="error">Selecciona un giro.</HelperText>:null}
     <TimezonePicker value={zone} onChange={setZone} locked={locked}/>{field==='timezone'?<HelperText type="error">Selecciona una zona válida.</HelperText>:null}
     <Text variant="bodySmall">El contacto, catálogo y ajustes se completan dentro de ese local.</Text>
     {reason?<InfoHint>{reason}</InfoHint>:null}
     <ActionButton mode="contained" icon="store-plus" disabled={locked||resource.loading||!!resource.error||!!reason} loading={busy} onPress={()=>void save()}>Crear local</ActionButton>
    </View></Accordion></Section>
    <Section title="Vincular un negocio existente"><Accordion title="Elegir un negocio de la misma empresa" titleNumberOfLines={0}><View style={styles.gap}>
     <Text variant="bodyMedium">Solo negocios donde eres propietario, sin otra suscripción ni copropietario activo. Confirma que pertenecen a la misma empresa; no se trasladan trabajadores ni registros.</Text>
     {reason&&snapshot.candidates.length>0?<InfoHint>{reason}</InfoHint>:null}
     {!snapshot.candidates.length?<Text variant="bodyMedium">No hay negocios disponibles para vincular.</Text>:snapshot.candidates.slice(0,50).map(c=><RecordRow key={c.id} title={c.name}><Text>{c.workers} {c.workers===1?'trabajador activo':'trabajadores activos'}</Text>{plan&&c.workers>plan.max_workers_per_location?<Text>Su equipo supera los lugares incluidos en este plan.</Text>:null}<ActionButton accessibilityLabel={'Vincular '+c.name} disabled={locked||resource.loading||!!resource.error||!!reason||!!plan&&c.workers>plan.max_workers_per_location} onPress={()=>{confirmRead.current=resource.data;setConfirm(c);}}>Vincular local</ActionButton></RecordRow>)}
     {snapshot.candidates.length>50?<Text>Mostramos los primeros 50 negocios. Consulta al administrador para revisar más.</Text>:null}</View></Accordion>
    </Section>
   </>:null}
   {!receipt?<><Section title="Locales incluidos">{!snapshot.locations.length?<Text variant="bodyMedium">Los locales aparecen aquí al activar la suscripción.</Text>:snapshot.locations.map(l=><RecordRow key={l.id} title={l.name}><Text>{workerCapacityLabel(l.workers,plan?.max_workers_per_location??null)}</Text><Text variant="bodySmall">{l.timezone}</Text>{!l.accessible?<Text>No tienes acceso operativo activo a este local.</Text>:null}</RecordRow>)}</Section>
   <Section title="Cerrar o reabrir locales" headingId={lifecycleHeadingId}><AttentionReadState headingId={lifecycleHeadingId} loading={lifecycle.loading} error={lifecycle.error} onRetry={lifecycle.retry}/><Accordion title="Consultar estado y opciones de cierre" titleNumberOfLines={0}><View style={styles.gap}>
    <Text variant="bodyMedium">Cierra desde otro local para conservar acceso a la administración. No se borran registros; cerrar libera un lugar y retira accesos e invitaciones. Los trabajos y reclamaciones pendientes deben resolverse antes.</Text>
    {!lifecycle.loading&&!lifecycle.error&&lifecycle.data&&!lifecycle.data.account_id?<Text variant="bodyMedium">Primero vincula una suscripción para administrar el cierre de locales.</Text>:null}
    {lifecycle.data?.locations.map(l=><RecordRow key={l.id} title={l.name}><StateLabel label={l.closed_at?'Cerrado desde '+workshopDate(l.closed_at,timezone):'Abierto'} icon="store-outline"/>{l.id===scope.businessId?<Text>Este es el local actual. Cambia a otro para cerrarlo.</Text>:<><Text variant="bodySmall">{receipt?'Primero actualiza y elige el local tras la confirmación.':locked?'Primero termina o comprueba el intento pendiente.':resource.loading||lifecycle.loading?'Estamos actualizando los locales.':resource.error||lifecycle.error?'Reintenta la consulta antes de cambiar el local.':l.closed_at?reason||'Reabrir usa un lugar del plan. Los trabajadores necesitan una nueva invitación.':'Cerrar conserva los registros y permite reabrir después.'}</Text><ActionButton accessibilityLabel={(l.closed_at?'Reabrir ':'Cerrar ')+l.name} disabled={locked||!!receipt||resource.loading||!!resource.error||lifecycle.loading||!!lifecycle.error||!!l.closed_at&&!!reason} onPress={()=>{lifecycleConfirmRead.current={main:resource.data,lifecycle:lifecycle.data};setLifecycleConfirm({row:l,action:l.closed_at?'reopen':'close'});}}>{l.closed_at?'Reabrir local':'Cerrar local'}</ActionButton></>}</RecordRow>)}</View></Accordion>
   </Section></>:null}
  </>:null}
  <Portal><Dialog focusReturnId={headingId} visible={!!confirm||release} onDismiss={()=>{if(!busy){setConfirm(null);setRelease(false);}}}><Dialog.Title>{release?'Liberar intento':'Vincular local'}</Dialog.Title><Dialog.Content><Text>{release?'Esto no deshace un local ya guardado. Comprobar el intento es la opción segura si solo faltó la respuesta. Consultaremos nuevamente antes de permitir otro.':`¿${confirm?.name} pertenece a la misma empresa? Compartirá esta suscripción y ocupará un local, sin mezclar sus datos.`}</Text>{!release&&(resource.loading||resource.error||confirmStale)?<Text>{resource.loading?'Estamos actualizando los locales. Espera antes de vincular.':resource.error?'No se pudieron consultar los locales. Vuelve sin vincular y reintenta la consulta.':'La información se actualizó. Vuelve y elige nuevamente el negocio.'}</Text>:null}</Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>{setConfirm(null);setRelease(false);}}>{release?'Conservar intento':'Volver sin vincular'}</ActionButton><ActionButton loading={busy} disabled={!release&&(resource.loading||!!resource.error||confirmStale)} onPress={()=>release?void clear():confirm&&void save({business_id:scope.businessId,operation_key:randomUUID(),action:'link',target_business_id:confirm.id,confirm_same_company:true})}>{release?'Liberar y consultar':'Vincular local'}</ActionButton></Dialog.Actions></Dialog></Portal>
  <Portal><Dialog focusReturnId={headingId} visible={!!lifecycleConfirm} onDismiss={()=>{if(!busy)setLifecycleConfirm(null);}}><Dialog.Title>{lifecycleConfirm?.action==='close'?'Cerrar local':'Reabrir local'}</Dialog.Title><Dialog.Content><Text>{lifecycleConfirm?.row.name}</Text><Text>{lifecycleConfirm?.action==='close'?'Se conservarán los datos, se liberará el lugar del plan y se retirarán todos los accesos e invitaciones de ese local. No podrás entrar hasta reabrirlo.':'Se recuperará tu acceso como propietario y se ocupará un lugar del plan. Los accesos de trabajadores y las invitaciones antiguas no se restauran.'}</Text>{resource.loading||lifecycle.loading||resource.error||lifecycle.error||lifecycleConfirmStale?<Text>{resource.loading||lifecycle.loading?'Estamos actualizando los locales. Espera antes de continuar.':resource.error||lifecycle.error?'No se pudieron consultar los locales. Vuelve sin cambios y reintenta la consulta.':'La información se actualizó. Vuelve y elige nuevamente el local.'}</Text>:null}</Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setLifecycleConfirm(null)}>Volver sin cambios</ActionButton><ActionButton loading={busy} disabled={resource.loading||!!resource.error||lifecycle.loading||!!lifecycle.error||lifecycleConfirmStale} onPress={()=>lifecycleConfirm&&void save({business_id:scope.businessId,operation_key:randomUUID(),action:lifecycleConfirm.action,target_business_id:lifecycleConfirm.row.id,expected_version:lifecycleConfirm.row.version,confirm:true})}>{lifecycleConfirm?.action==='close'?'Cerrar local':'Reabrir local'}</ActionButton></Dialog.Actions></Dialog></Portal>
 </Page>;
}

export function TeamCapacityPanel({service,scope}:{service:BusinessLocations;scope:TeamScope}){
 const load=useCallback((signal:AbortSignal)=>service.read(scope,signal),[service,scope.actorId,scope.businessId]);const r=useRemoteResource(load,false,locationReadError);useRefreshOnFocus(r.retry);
 const plan=r.data?.subscription,row=r.data?.locations.find(l=>l.id===scope.businessId);
 return <Section title="Lugares del equipo"><DataState loading={r.loading} error={r.error} onRetry={r.retry}/>{plan&&row?<><Text>{workerCapacityLabel(row.workers,plan.max_workers_per_location)}</Text><Text>El propietario no consume un lugar. Una invitación pendiente no reserva capacidad; se comprueba al aceptarla.</Text>{Date.parse(plan.period_end)<=Date.parse(r.data!.server_now)?<Text>La suscripción venció. Renueva para activar trabajadores nuevos; los accesos actuales se conservan.</Text>:null}</>:r.data?<Text>Sin suscripción vinculada. Los accesos existentes se conservan.</Text>:null}</Section>;
}
