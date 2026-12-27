import { navigationHeader, navigationTheme } from '../theme';
import {useVolatileDraftUnload} from './useVolatileDraftUnload';
import {Subscriptions,SubscriptionJournal} from '../data/subscriptions';
import {createCheckoutInvoker} from '../data/online-checkout';
import {JobEstimates,EstimateJournal} from '../data/job-estimates';
import {BusinessReport} from '../data/business-report';
import {CustomerTracking,incomingTracking} from '../data/customer-tracking';
import {CustomerTrackingScreen} from './CustomerTrackingScreen';
import {AttentionService,AttentionJournal} from '../data/attention';
import {MaterialReplacements,ReplacementJournal} from '../data/material-replacements';
import {ClaimInterventions,InterventionJournal} from '../data/claim-interventions';
import {WarrantyClaims,ClaimJournal} from '../data/warranty-claims';
import {WorkerTeamService} from '../data/worker-team';
import {PasswordRecovery} from '../data/password-recovery';
import {PasswordRecoveryScreen} from './PasswordRecoveryScreen';
import {readConfirmationLink,verifyConfirmation,type ConfirmationStatus} from '../data/auth-confirmation';
import {AuthConfirmationScreen} from './AuthConfirmationScreen';
import {IncomingInvites,AcceptanceDrafts} from '../data/incoming-invite';
import {WorkerSignup,webConfirmationRedirect} from '../data/worker-signup';
import {BusinessSetupService,SetupJournal} from '../data/business-setup';
import {normalizeOwnerSetup,normalizeSectorChange} from '../domain/business-setup';
import {OwnerRegistrationScreen} from './OwnerRegistrationScreen';
import {OwnerSetupScreen} from './OwnerSetupScreen';
import {useIncomingInvite} from './useIncomingInvite';
import {WorkerInvitationScreen} from './WorkerInvitationScreen';
import {BusinessLocations} from '../data/business-locations';
import {normalizeLocationRequest} from '../domain/business-locations';
import {TeamDrafts} from '../data/team-drafts';
import {CompletionNoticeService} from '../data/completion-notice';
import {MessageHistoryService} from '../data/message-history';
import {BusinessSettingsService,SettingsDrafts} from '../data/business-settings';
import {VehicleCovers,CoverDrafts} from '../data/vehicle-cover';
import {CustomerRecords} from '../data/customer-records';
import {RecordDrafts} from '../data/record-drafts';
import {SupplyCatalog} from '../data/supply-catalog';
import {SupplyDraftStore} from '../data/supply-drafts';
import { ServiceCatalog } from '../data/service-catalog';
import { CatalogDraftStore } from '../data/catalog-drafts';
import { MaterialEditDraftStore } from '../data/material-edit-drafts';
import { JobMediaService } from '../data/job-media';
import { createMediaPort } from '../data/supabase-media-port';
import { createMediaRuntime } from '../data/media-runtime';
import { SupabasePayments } from '../data/job-payments';
import { PaymentDraftStore } from '../data/payment-drafts';
import { SupabaseFollowup } from '../data/job-followup';
import { FollowupDraftStore } from '../data/followup-drafts';
import { ServiceEditDraftStore } from '../data/service-edit-drafts';
import { SupabaseJobItems } from '../data/supabase-job-items';
import { JobItemDraftStore } from '../data/job-item-drafts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { LoadingIndicator } from './LoadingFeedback';
import { ActionButton as Button } from './components';
import { createAppSupabaseClient } from '../data/supabase-client';
import { SupabaseAuthService, authErrorMessage, type AuthPerson } from '../data/supabase-auth';
import type { SignInInput } from '../domain/access';
import { AccessContext, type PublicRoutes } from './AccessContext';
import { WelcomeScreen } from './WelcomeScreen';
import { LoginScreen } from './LoginScreen';
import { Page } from './shared';
import { WorkshopReader } from '../data/workshop-read';
import { createWorkshopReadPort } from '../data/supabase-workshop-port';
import {withRequestDeadline} from '../data/request-deadline';
import { SupabaseReceptionService } from '../data/supabase-reception';
import { DraftStore } from '../domain/draft';
import { createReceptionStorage } from '../data/reception-storage';
import { WorkshopApp } from './WorkshopApp';

const Stack = createNativeStackNavigator<PublicRoutes>();
const InvitationStack=createNativeStackNavigator<{Invitation:undefined}>();

export function SupabaseAuthApp({ url, publishableKey }: { url: string; publishableKey: string }) {
  const [tracking,setTracking]=useState(()=>Platform.OS==='web'&&typeof window!=='undefined'?incomingTracking(window.location.href):null);
  useEffect(()=>{if(tracking&&Platform.OS==='web')window.history.replaceState(null,'',tracking.cleanUrl);},[tracking]);
  const [confirmation,setConfirmation]=useState(()=>Platform.OS==='web'&&typeof window!=='undefined'?readConfirmationLink(window.location.href):{link:null,cleanUrl:''});
  const [confirmationStatus,setConfirmationStatus]=useState<ConfirmationStatus|'loading'>('loading'),[confirmationAttempt,setConfirmationAttempt]=useState(0),[openLogin,setOpenLogin]=useState(false);
  const client = useMemo(() => createAppSupabaseClient(url, publishableKey), [url, publishableKey]);
  const operationPort = useMemo(() => createWorkshopReadPort(client), [client]);
  const service = useMemo(() => new SupabaseAuthService(client.auth), [client]);
  const recoveryService = useMemo(() => new PasswordRecovery(client.auth), [client]);
  const [recoveryFlow, setRecoveryFlow] = useState(false);
  const mediaService = useMemo(() => new JobMediaService(createMediaPort(client)), [client]);
  const mediaRuntime = useMemo(() => createMediaRuntime(), []);
  const reader = useMemo(() => new WorkshopReader(createWorkshopReadPort(client)), [client]);
  const estimates=useMemo(()=>({service:new JobEstimates(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new EstimateJournal(createReceptionStorage())}),[client]);
  const subscriptions=useMemo(()=>({service:new Subscriptions(operationPort,async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new SubscriptionJournal(createReceptionStorage()),checkout:createCheckoutInvoker((name,options)=>client.functions.invoke(name,options))}),[client,operationPort]);
  const locations=useMemo(()=>({service:new BusinessLocations(operationPort,async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new SetupJournal(createReceptionStorage(),normalizeLocationRequest,'locations')}),[client,operationPort]);
  const report=useMemo(()=>new BusinessReport(estimates.service),[estimates]);
  const trackingService=useMemo(()=>new CustomerTracking(estimates.service),[estimates]);
  const trackingPort=useMemo(()=>createWorkshopReadPort(client),[client]);
  const claimsService=useMemo(()=>new WarrantyClaims(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const attention=useMemo(()=>({service:new AttentionService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new AttentionJournal(createReceptionStorage())}),[client]);
  const replacements=useMemo(()=>({service:new MaterialReplacements(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new ReplacementJournal(createReceptionStorage())}),[client]);
  const claimJournal=useMemo(()=>new ClaimJournal(createReceptionStorage()),[]);
  const claimInterventions=useMemo(()=>({service:new ClaimInterventions(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),journal:new InterventionJournal(createReceptionStorage())}),[client]);
  const settingsService=useMemo(()=>new BusinessSettingsService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const noticeService=useMemo(()=>new CompletionNoticeService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const teamService=useMemo(()=>new WorkerTeamService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const teamDrafts=useMemo(()=>new TeamDrafts(createReceptionStorage()),[]);
  const incomingStore=useMemo(()=>new IncomingInvites(createReceptionStorage()),[]);
  const incoming=useIncomingInvite(incomingStore);
  const acceptanceDrafts=useMemo(()=>new AcceptanceDrafts(createReceptionStorage()),[]);
  const workerSignup=useMemo(()=>new WorkerSignup(client.auth,webConfirmationRedirect(Platform.OS==='web'&&typeof window!=='undefined'?window.location.origin:undefined)),[client]);
  const businessSetup=useMemo(()=>new BusinessSetupService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;},settingsService),[client,settingsService]);
  const ownerJournal=useMemo(()=>new SetupJournal(createReceptionStorage(),normalizeOwnerSetup,'owner'),[]);
  const sectorJournal=useMemo(()=>new SetupJournal(createReceptionStorage(),normalizeSectorChange,'sector'),[]);
  const [ownerFlow,setOwnerFlow]=useState(false),[workshopEpoch,setWorkshopEpoch]=useState(0);
  const [manualInvite,setManualInvite]=useState(false);
  const historyService=useMemo(()=>new MessageHistoryService(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const settingsDrafts=useMemo(()=>new SettingsDrafts(createReceptionStorage()),[]);
  const coverService=useMemo(()=>new VehicleCovers(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const coverDrafts=useMemo(()=>new CoverDrafts(createReceptionStorage()),[]);
  const recordService=useMemo(()=>new CustomerRecords(createWorkshopReadPort(client),async()=>{const {data,error}=await withRequestDeadline(()=>client.auth.getUser());return error?null:data.user?.id??null;}),[client]);
  const recordDrafts=useMemo(()=>new RecordDrafts(createReceptionStorage()),[]);
  const receiver = useMemo(() => new SupabaseReceptionService({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async receive(request) {
      return operationPort.rpc(request.vehicle.mode==='new'&&(request.vehicle.asset_kind||request.vehicle.serial_number!==undefined)?'receive_asset_job':'receive_job',request);
    },
  }), [client]);
  const itemWriter = useMemo(() => new SupabaseJobItems({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async editMaterial(request) { return operationPort.rpc('edit_job_material',request); },
    async edit(request) { return operationPort.rpc('edit_job_service',request); },
    async add(request) { return operationPort.rpc('add_job_item',request); },
  }), [client]);
  const followupWriter = useMemo(() => new SupabaseFollowup({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async update(request) { return operationPort.rpc('update_job_followup',request); },
  }), [client]);
  const paymentWriter = useMemo(() => new SupabasePayments({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async write(request) { return operationPort.rpc('write_job_payment',request); },
  }), [client]);
  const catalogService = useMemo(() => new ServiceCatalog({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async read(businessId, signal) { return operationPort.rpc('read_service_catalog',{business_id:businessId},signal); },
    async write(request) { return operationPort.rpc('write_service_catalog',request); },
  }), [client]);
  const catalogDrafts = useMemo(() => new CatalogDraftStore(createReceptionStorage()), []);
  const supplyService = useMemo(() => new SupplyCatalog({
    async actor() { const { data, error } = await withRequestDeadline(()=>client.auth.getUser()); return error ? null : data.user?.id ?? null; },
    async read(businessId, signal) { return operationPort.rpc('read_supply_catalog',{business_id:businessId},signal); },
    async write(request) { return operationPort.rpc('write_supply_catalog',request); },
  }), [client]);
  const supplyDrafts = useMemo(() => new SupplyDraftStore(createReceptionStorage()), []);
  const paymentDrafts = useMemo(() => new PaymentDraftStore(createReceptionStorage()), []);
  const followupDrafts = useMemo(() => new FollowupDraftStore(createReceptionStorage()), []);
  const materialDrafts = useMemo(() => new MaterialEditDraftStore(createReceptionStorage()), []);
  const serviceDrafts = useMemo(() => new ServiceEditDraftStore(createReceptionStorage()), []);
  const itemDrafts = useMemo(() => new JobItemDraftStore(createReceptionStorage()), [client]);
  const drafts = useMemo(() => new DraftStore(createReceptionStorage(), 'supabase'), [client]);
  useVolatileDraftUnload(settingsDrafts,drafts);
  const validatedActor = useRef<string | null>(null);
  const [person, setPerson] = useState<AuthPerson | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);
  const signingOut = useRef(false);

  useEffect(()=>{
    if(!confirmation.link)return;
    // Remove credentials before network validation or navigation; do not log the original URL.
    if(Platform.OS==='web')window.history.replaceState(window.history.state,'',confirmation.cleanUrl);
    let active=true;setConfirmationStatus('loading');
    void verifyConfirmation(client.auth,confirmation.link).then(status=>{if(active)setConfirmationStatus(status);});
    return()=>{active=false;};
  },[client,confirmation,confirmationAttempt]);
  useEffect(()=>{
    if(!person)return;let active=true;
    void ownerJournal.read(person.id).then(pending=>{if(active&&pending)setOwnerFlow(true);}).catch(()=>{if(active)setOwnerFlow(true);});
    return()=>{active=false;};
  },[person?.id,ownerJournal]);

  useEffect(() => {
    const subscription = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') { request.current++; validatedActor.current = null; setPerson(null); setReady(true); }
      else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (session?.user.id !== validatedActor.current) { validatedActor.current = null; setPerson(null); setReady(false); }
        setAttempt(a => a + 1);
      }
      // Do not await Auth calls inside its state callback (the SDK holds a lock).
    }).data.subscription;
    const refresh = () => {
      if (AppState.currentState === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    };
    const state = Platform.OS !== 'web' ? AppState.addEventListener('change', refresh) : null;
    if (Platform.OS !== 'web') refresh();
    return () => { request.current++; subscription.unsubscribe(); state?.remove(); client.auth.stopAutoRefresh(); };
  }, [client]);

  useEffect(() => {
    const version = ++request.current;
    if (!validatedActor.current) setReady(false);
    setError('');
    void service.restore().then(user => {
      if (request.current === version) { validatedActor.current = user?.id ?? null; setPerson(user); setReady(true); }
    }).catch(e => {
      if (request.current === version) { validatedActor.current = null; setPerson(null); setReady(false); setError(authErrorMessage(e)); }
    });
    return () => { if (request.current === version) request.current++; };
  }, [attempt, service]);

  if(tracking)return <CustomerTrackingScreen port={trackingPort} token={tracking.token} onClose={()=>setTracking(null)}/>;

  const signIn = async (input: SignInInput) => {
    const version = ++request.current;
    const user = await service.signIn(input);
    if (request.current === version) { validatedActor.current = user?.id ?? null; setPerson(user); setReady(true); }
  };
  const signOut = async () => {
    if (signingOut.current) return;
    signingOut.current = true; request.current++; setError('');
    try { await service.signOut(); setPerson(null); }
    catch (e) { setError(authErrorMessage(e)); throw e; }
    finally { signingOut.current = false; }
  };

  if(confirmation.link)return <AuthConfirmationScreen signup={workerSignup} signedIn={!!person} sessionKnown={ready} status={confirmationStatus} onContinue={()=>{setConfirmation({link:null,cleanUrl:''});setOpenLogin(true);}} onRecovery={()=>{setConfirmation({link:null,cleanUrl:''});setRecoveryFlow(true);}} onRetry={()=>setConfirmationAttempt(n=>n+1)}/>;
  if (recoveryFlow) return <PasswordRecoveryScreen service={recoveryService} onClose={()=>{setRecoveryFlow(false);setAttempt(n=>n+1);}}/>;
  if (!ready) return <Page>{error ? <>
    <Text accessibilityRole="alert">{error}</Text>
    <Button mode="contained" onPress={() => setAttempt(a => a + 1)}>Reintentar conexión</Button>
  </> : <LoadingIndicator label="Validando sesión" />}</Page>;

  if(incoming.loading||incoming.error)return <Page>{incoming.error?<><Text accessibilityRole="alert">{incoming.error}</Text><Button onPress={()=>void incoming.refresh()}>Reintentar invitación</Button></>:<LoadingIndicator label="Recuperando invitación"/>}</Page>;
  if(incoming.token||manualInvite)return <AccessContext.Provider value={{signIn,mode:'supabase',openRecovery:()=>{setOwnerFlow(false);setRecoveryFlow(true);}}}>
    <NavigationContainer theme={navigationTheme}>
      <InvitationStack.Navigator screenOptions={navigationHeader}><InvitationStack.Screen name="Invitation" options={{title:'Invitación al negocio'}}>
        {()=> <WorkerInvitationScreen key={`${person?.id??'public'}:${incoming.token??'entry'}:${incoming.epoch}`} token={incoming.token} person={person} service={teamService} drafts={acceptanceDrafts} signup={workerSignup} onCapture={incoming.capture} onClose={async expected=>{await incoming.clear(expected);setManualInvite(false);}} signOut={signOut}/>}
      </InvitationStack.Screen></InvitationStack.Navigator>
    </NavigationContainer>
  </AccessContext.Provider>;

  if(person&&ownerFlow)return <OwnerSetupScreen key={person.id} actorId={person.id} service={businessSetup} journal={ownerJournal} onDone={()=>{setOwnerFlow(false);setWorkshopEpoch(n=>n+1);}} onClose={()=>setOwnerFlow(false)}/>;
  if (person) return <WorkshopApp locations={locations} subscriptions={subscriptions} trackingService={trackingService} estimates={estimates} report={report} attention={attention} replacements={replacements} claimInterventions={claimInterventions} claimsService={claimsService} claimJournal={claimJournal} onCreateBusiness={()=>setOwnerFlow(true)} businessSetup={businessSetup} sectorJournal={sectorJournal} teamService={teamService} teamDrafts={teamDrafts} noticeService={noticeService} historyService={historyService} settingsService={settingsService} settingsDrafts={settingsDrafts} coverService={coverService} coverDrafts={coverDrafts} recordService={recordService} recordDrafts={recordDrafts} supplyService={supplyService} supplyDrafts={supplyDrafts} catalogService={catalogService} catalogDrafts={catalogDrafts} mediaService={mediaService} mediaRuntime={mediaRuntime} paymentWriter={paymentWriter} paymentDrafts={paymentDrafts} followupWriter={followupWriter} followupDrafts={followupDrafts} key={person.id+':'+workshopEpoch} reader={reader} receiver={receiver} drafts={drafts} itemWriter={itemWriter} itemDrafts={itemDrafts} serviceDrafts={serviceDrafts} materialDrafts={materialDrafts} actorId={person.id} signOut={signOut} />;

  return <AccessContext.Provider value={{ signIn, mode: 'supabase',openInvite:()=>setManualInvite(true),openRecovery:()=>{setOwnerFlow(false);setRecoveryFlow(true);} }}>
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator initialRouteName={openLogin?'Login':'Welcome'} screenOptions={navigationHeader}>
        <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ title: 'Trabajos', headerShown: false }} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Iniciar sesión' }} />
        <Stack.Screen name="Register" options={{title:'Crear cuenta'}}>{props=><OwnerRegistrationScreen {...props} signup={workerSignup} onStart={()=>setOwnerFlow(true)} onExisting={()=>setOwnerFlow(false)}/>}</Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  </AccessContext.Provider>;
}
