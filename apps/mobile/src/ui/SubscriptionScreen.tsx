import {WorkMasthead} from './work-surfaces';
import {OnlineCheckoutPanel} from './OnlineCheckoutPanel';
import type {CheckoutInvoker} from '../data/online-checkout';
import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {Platform,View} from 'react-native';
import { Text, Portal, List } from 'react-native-paper';
import { ChoiceCard, FormFields } from './forms';
import { SectionHeading } from './workspace';
import { useRouteHeading } from './useRouteHeading';
import {randomUUID} from 'expo-crypto';
import {Subscriptions,SubscriptionJournal} from '../data/subscriptions';
import {SubscriptionError,subscriptionPlans,subscriptionTerms,subscriptionErrorMessage,subscriptionReadErrorMessage,type CheckoutRequest,type CheckoutReceipt,type SubscriptionScope,type SubscriptionMonths} from '../domain/subscriptions';
import { StateLabel, InfoHint } from './secondary-feedback';
import {Page,Section} from './shared';
import {ActionButton,DataState,workshopDate} from './components';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
import {focusSaveOutcome} from './save-feedback';

// Operational Paper form, low variance (2), no decorative motion (1), normal density (5).
export function SubscriptionScreen({service,journal,scope,timezone,checkout}:{service:Subscriptions;journal:SubscriptionJournal;scope:SubscriptionScope;timezone:string;checkout?:CheckoutInvoker}){
 const headingId=useRouteHeading();
 const load=useCallback(async(signal:AbortSignal)=>{const [snapshot,pending]=await Promise.all([service.read(scope,signal),journal.read(scope)]);return {snapshot,pending};},[service,journal,scope.actorId,scope.businessId]);
 const resource=useRemoteResource(load,false,subscriptionReadErrorMessage);useRefreshOnFocus(resource.retry);
 const readState=useRef(resource);readState.current=resource;
 const [plan,setPlan]=useState<'personal'|'business'>('business'),[months,setMonths]=useState<SubscriptionMonths>(1);
 const [localPending,setPending]=useState<CheckoutRequest|null|undefined>(),[receipt,setReceipt]=useState<CheckoutReceipt|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[release,setRelease]=useState(false);
 const guard=useRef(false);
 const pending=localPending===undefined?resource.data?.pending??null:localPending;
 const feedbackId=useId(),saveOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;saveOrigin.current=undefined;};},[]));
 useEffect(()=>{if(!routeActive.current){saveOrigin.current=undefined;return;}if(busy||saveOrigin.current===undefined)return;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web')focusSaveOutcome({pending:!!pending,error,storageError:'',generalError:!!error,feedbackId,storageId:feedbackId,headingId},origin,document);},[busy,pending,error,feedbackId,headingId]);
 const snapshot=resource.data?.snapshot,current=snapshot?.subscription;
 const finish=async(r:CheckoutRequest)=>{const cleared=await journal.clear(scope,r.operation_key);if(!cleared&&await journal.read(scope)!==null)throw new SubscriptionError('STORAGE_ERROR');setPending(null);resource.retry();};
 const pay=async()=>{
  if(guard.current||!snapshot||resource.loading||resource.error)return;const startingRead=readState.current.data;guard.current=true;setBusy(true);setError('');
  const quoted=snapshot.catalog.plans.find(p=>p.code===plan)?.periods.find(t=>t.months===months)?.amount_cents;
  if(!pending&&quoted===undefined){guard.current=false;setBusy(false);return;}
  const r=pending??{business_id:scope.businessId,action:'checkout' as const,operation_key:randomUUID(),plan_code:plan,months,expected_version:current?.version??0,price_version:snapshot.catalog.price_version,quoted_amount_cents:quoted!,acknowledge_simulation:true as const};
  let confirmed=!!receipt;
  try{
   if(receipt){await finish(r);return;}
   try{await journal.begin(scope,r);}catch(preparationError){
    // The local write may have succeeded despite its acknowledgement failing.
    let recovered:CheckoutRequest|null=null;try{recovered=await journal.read(scope);}catch{}
    setPending(recovered??r);throw preparationError;
   }setPending(r);
   if(!pending&&(readState.current.loading||!!readState.current.error||readState.current.data!==startingRead)){setError('La suscripción se está actualizando o cambió durante la preparación. Esta solicitud no se envió; vuelve a consultar antes de reintentar.');return;}
   const result=await service.checkout(scope,r);confirmed=true;setReceipt(result);await finish(r);
  }catch(e){setError(confirmed?'La activación simulada ya se confirmó, pero falta completar la confirmación local. Vuelve a intentarlo.':subscriptionErrorMessage(e));}
  finally{guard.current=false;setBusy(false);}
 };
 const releaseAttempt=async()=>{
  if(guard.current||!pending)return;guard.current=true;setBusy(true);setError('');
  try{await finish(pending);setReceipt(null);setRelease(false);}catch(e){setRelease(false);setError(subscriptionErrorMessage(e));}finally{guard.current=false;setBusy(false);}
 };
 const active=!!current&&!!snapshot&&Date.parse(current.period_end)>Date.parse(snapshot.server_now);
 const selectedPlan=pending?.plan_code??plan,selectedMonths=pending?.months??months;
 const planLabel=(p:string)=>subscriptionPlans.find(x=>x.code===p)?.label??p;
 const total=pending?.quoted_amount_cents??snapshot?.catalog.plans.find(p=>p.code===selectedPlan)?.periods.find(t=>t.months===selectedMonths)?.amount_cents;
 const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100)+' MXN';
 const legacy=!!snapshot&&(snapshot.simulation_enabled||!!pending);
 return <Page>
  <WorkMasthead label="ADMINISTRACIÓN"><SectionHeading title="Mi suscripción" headingId={headingId} subtitle="Plan, capacidad y vigencia de tu empresa." prominent /></WorkMasthead>
  <AttentionReadState headingId={headingId} loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  <View nativeID={feedbackId} accessibilityLabel={error||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>{error?<DataState error={error}/>:null}</View>
  {receipt?<Section title="Operación correcta"><Text accessibilityLiveRegion="polite">Pago simulado completado. No se realizó ningún cargo.</Text><Text>Plan {planLabel(receipt.plan_code)} · {subscriptionTerms.find(t=>t.months===receipt.months)?.label} · {money(receipt.amount_cents)}</Text><Text>Periodo confirmado: {workshopDate(receipt.period_start,timezone)} a {workshopDate(receipt.period_end,timezone)}</Text>{!pending?<ActionButton onPress={()=>{setReceipt(null);setPending(undefined);resource.retry();}}>Volver a mi suscripción</ActionButton>:null}</Section>:null}
  {snapshot?<>
   {!receipt&&!resource.loading&&!resource.error?<Section title="Plan actual" tone="summary">
    {current?<><Text variant="titleLarge">{planLabel(current.plan_code)}</Text><StateLabel label={active?'Vigente':'Vencido'} icon="calendar-clock-outline"/><Text variant="bodySmall">Vigencia hasta {workshopDate(current.period_end,timezone)}</Text><Text variant="bodyLarge">Capacidad contratada: {current.max_locations} {current.max_locations===1?'local':'locales'} · {current.max_workers_per_location===0?'Sin lugares para trabajadores; el propietario no ocupa lugar.':<>{current.max_workers_per_location} {current.max_workers_per_location===1?'trabajador':'trabajadores'} por local, además del propietario.</>}</Text><Text variant="bodySmall">{current.source==='simulation'?'Activación con pago simulado; sin cargo.':current.source==='provider'?'Pagado con Mercado Pago.':'Contrato registrado.'}</Text></>:<Text variant="bodySmall">Todavía no hay una suscripción asignada. Tus accesos actuales se conservan.</Text>}
   </Section>:null}
   {!receipt&&!legacy&&checkout?<OnlineCheckoutPanel checkout={checkout} businessId={scope.businessId} initialLocations={current?.max_locations??1}/>:null}
   {!receipt&&(legacy||!checkout)?<>
    <Section title="Elegir plan">
     <FormFields>{subscriptionPlans.filter(p=>p.selfService).map(p=><ChoiceCard key={p.code} label={p.label} selected={selectedPlan===p.code} disabled={busy||!!pending} onPress={()=>setPlan(p.code as 'personal'|'business')}><Text variant="bodyLarge">{p.summary}</Text></ChoiceCard>)}</FormFields>
     <Accordion title="Enterprise · Por cotización" titleNumberOfLines={0}><Text variant="bodySmall">Por cotización directa según locales, equipo y necesidades especiales. No se activa sin una propuesta acordada.</Text></Accordion>
    </Section>
    <Section title="Periodo">
     <FormFields compact>{subscriptionTerms.map(t=>{const price=snapshot.catalog.plans.find(p=>p.code===selectedPlan)?.periods.find(p=>p.months===t.months)?.amount_cents;return <ChoiceCard key={t.months} label={t.label} selected={selectedMonths===t.months} disabled={busy||!!pending} onPress={()=>setMonths(t.months)}><Text variant="titleSmall">{price===undefined?'Precio no disponible':money(price)}</Text></ChoiceCard>;})}</FormFields>
     <Text variant="bodySmall">Sin renovación automática. Renovar el mismo plan suma tiempo desde el vencimiento si todavía está vigente.</Text>
    </Section>
    <Section title="Resumen de contratación" tone="summary"><Text>{planLabel(selectedPlan)} · {subscriptionTerms.find(t=>t.months===selectedMonths)?.label}</Text><Text variant="headlineSmall">{total===undefined?'Total no disponible':money(total)}</Text>
    <InfoHint>{snapshot.simulation_enabled||pending?'Pago simulado · Sin cargo real. Precios provisionales; se asigna el plan y su vigencia.':'Precios provisionales. La activación no está disponible.'}</InfoHint></Section>
    {pending?<><Text>Hay un intento pendiente. Conservamos plan y periodo para reintentar sin duplicar la vigencia.</Text><PendingTabWarning/></>:null}
    {active&&current?.plan_code!==selectedPlan?<Text>El cambio durante una vigencia activa todavía no está disponible; selecciona tu plan actual para renovarlo.</Text>:null}
   </>:null}
   {(snapshot.simulation_enabled||pending)&&(!receipt||pending)?<ActionButton mode="contained" icon="credit-card-outline" loading={busy} disabled={resource.loading||!!resource.error||(!pending&&active&&current?.plan_code!==selectedPlan)} onPress={()=>{if(Platform.OS==='web')saveOrigin.current=document.activeElement;void pay();}}>{receipt&&pending?'Finalizar confirmación':pending?'Comprobar activación pendiente':'Simular pago y activar plan'}</ActionButton>:!receipt&&!checkout?<Text>El cobro todavía no está habilitado.</Text>:null}
   {pending&&!receipt?<ActionButton mode="text" disabled={busy} onPress={()=>setRelease(true)}>Liberar intento local</ActionButton>:null}
  </>:null}
  <Portal><Dialog visible={release} onDismiss={()=>{if(!busy)setRelease(false);}}><Dialog.Title>Liberar intento</Dialog.Title><Dialog.Content><Text>Esto no revierte una activación que ya se haya guardado. Consultaremos la suscripción antes de permitir otro intento. Si solo faltó la respuesta, usa primero Comprobar activación pendiente.</Text></Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setRelease(false)}>Conservar intento</ActionButton><ActionButton loading={busy} onPress={()=>void releaseAttempt()}>Liberar y consultar</ActionButton></Dialog.Actions></Dialog></Portal>
 </Page>;
}
