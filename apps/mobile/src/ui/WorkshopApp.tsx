import { Accordion } from './Accordion';
import { JobListRecord, HomeStatusSummary, HomePriorityEmpty, homeJobsVisual } from './home-jobs-presentation';
import { WorkMasthead, WorkReveal, WorkSurface } from './work-surfaces';
import { AttentionReadState } from './AttentionReadState';
import { DetailIdentity, detailVisual } from './detail-presentation';
import {DetailCopyGuard,DetailRecoveredCopies} from './DetailCopyGuard';
import { Dialog } from './AppDialog';
import { DetailWorkspace, MoneyOverview, SectionHeading, visual } from './workspace';
import { SelectionButton } from './SelectionButton';
import { useRouteHeading } from './useRouteHeading';
import type { PaymentSummary } from '../domain/job-payments';
import {JobFinancialLabel,useJobFinancialBatch} from './JobFinancialSummary';
import { layout, motion, navigationHeader, navigationTheme } from '../theme';
import type {BusinessLocations} from '../data/business-locations';
import type {LocationRequest} from '../domain/business-locations';
import {BusinessLocationsScreen} from './BusinessLocationsScreen';
import type {Subscriptions,SubscriptionJournal} from '../data/subscriptions';
import {SubscriptionScreen} from './SubscriptionScreen';
import type {CheckoutInvoker} from '../data/online-checkout';
import type {JobEstimates,EstimateJournal} from '../data/job-estimates';
import type {BusinessReport} from '../data/business-report';
import {JobEstimatesPanel} from './JobEstimatesPanel';
import {BusinessReportPanel} from './BusinessReportPanel';
import {JobDocumentButton} from './JobDocumentButton';
import {PeriodReportPanel} from './PeriodReportPanel';
import type {CustomerTracking} from '../data/customer-tracking';
import {CustomerTrackingPanel} from './CustomerTrackingPanel';
import type {AttentionService,AttentionJournal} from '../data/attention';
import type {MaterialReplacements,ReplacementJournal} from '../data/material-replacements';
import {AttentionScreen} from './AttentionScreen';
import {MaterialReplacementsPanel} from './MaterialReplacementsPanel';
import type {ClaimInterventions,InterventionJournal} from '../data/claim-interventions';
import {ClaimInterventionsPanel} from './ClaimInterventionsPanel';
import type {WarrantyClaims,ClaimJournal} from '../data/warranty-claims';
import {WarrantyClaimsPanel} from './WarrantyClaimsPanel';
import type {BusinessSetupService,SetupJournal} from '../data/business-setup';
import type {SectorChange} from '../domain/business-setup';
import {BusinessSectorPanel} from './BusinessSectorPanel';
import {BusinessVocabularyContext} from './BusinessVocabulary';
import {assetLabel} from '../domain/repair-sectors';
import {TeamScreen} from './TeamScreen';
import {DiagnosisPanel} from './DiagnosisPanel';
import type {WorkerTeamService} from '../data/worker-team';
import type {TeamDrafts} from '../data/team-drafts';
import type {CompletionNoticeService} from '../data/completion-notice';
import type {MessageHistoryService} from '../data/message-history';
import {BusinessSettingsScreen} from './BusinessSettingsScreen';
import type {BusinessSettingsService,SettingsDrafts} from '../data/business-settings';
import {CustomerMessageScreen} from './CustomerMessageScreen';
import {useCoverBatch,VehiclePhoto,PhotoQueryState} from './VehiclePhoto';
import type {VehicleCovers,CoverDrafts} from '../data/vehicle-cover';
import {CustomersScreen,CustomerProfileScreen} from './CustomersScreen';
import type {CustomerRecords} from '../data/customer-records';
import type {RecordDrafts} from '../data/record-drafts';
import {SupplyCatalogScreen} from './SupplyCatalogScreen';
import type {SupplyCatalog} from '../data/supply-catalog';
import type {SupplyDraftStore} from '../data/supply-drafts';
import { ServiceCatalogScreen } from './ServiceCatalogScreen';
import type { ServiceCatalog } from '../data/service-catalog';
import type { CatalogDraftStore } from '../data/catalog-drafts';
import type { MaterialEditDraftStore } from '../data/material-edit-drafts';
import { JobMediaPanel } from './JobMediaPanel';
import type { JobMediaService } from '../data/job-media';
import type { MediaRuntime } from '../data/media-runtime-types';
import { PaymentsPanel } from './PaymentsPanel';
import type { SupabasePayments } from '../data/job-payments';
import type { PaymentDraftStore } from '../data/payment-drafts';
import { FollowupPanel } from './FollowupPanel';
import type { SupabaseFollowup, FollowupState } from '../data/job-followup';
import type { FollowupDraftStore } from '../data/followup-drafts';
import type { ServiceEditDraftStore } from '../data/service-edit-drafts';
import type { SupabaseJobItems } from '../data/supabase-job-items';
import type { JobItemDraftStore } from '../data/job-item-drafts';
import { JobItemsPanel, type WarrantyItemsSnapshot } from './JobItemsPanel';
import { WarrantyPanel } from './WarrantyPanel';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentRef } from 'react';
import {hasSettingsCopies} from '../data/settings-volatile-copy';
import {hasReceptionCopies} from '../domain/reception-volatile-copy';
import {useVolatileDraftUnload} from './useVolatileDraftUnload';
import {focusAttentionFeedback} from './attention-feedback';
import { FlatList, Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { List, Portal, Text, useTheme } from 'react-native-paper';
import { SearchInput } from './SearchInput';
import { WorkshopAccessSelector } from './WorkshopAccessSelector';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WorkshopReader, type AccountAccess, type WorkshopAccess } from '../data/workshop-read';
import { randomUUID } from 'expo-crypto';
import { DraftStore } from '../domain/draft';
import { SupabaseReceptionService } from '../data/supabase-reception';
import { ReceptionForm } from './ReceiveScreen';
import type { DemoSession, JobPage, JobEvent, JobStatus } from '../domain/types';
import { ActionButton, DataState, JobCard, JobStatusBadge, workshopDate, statusLabels } from './components';
import { Page, Section, shortId, styles } from './shared';
import { useRemoteResource, useRefreshOnFocus } from './useRemoteResource';

import { homeStatuses, type HomeCursor } from '../domain/workshop-home';
import { workshopDocumentTitle } from './navigation-title';

type Routes = { Locations:undefined; Subscription:undefined; Inbox:{jobId?:string}|undefined; Team:undefined; Settings:undefined; Message:{jobId:string}; Customers:undefined; Customer:{customerId:string}; History:{customerId:string;vehicleId?:string}; Supplies:{kind:'store'|'material'}; Catalog: undefined; Home: undefined; Jobs: { status?: JobStatus } | undefined; Receive: undefined; Detail: { jobId: string } };
const Stack = createNativeStackNavigator<Routes>();
type WorkshopProps = {subscriptions?:{service:Subscriptions;journal:SubscriptionJournal;checkout?:CheckoutInvoker}; trackingService?:CustomerTracking;estimates?:{service:JobEstimates;journal:EstimateJournal};report?:BusinessReport; attention?:{service:AttentionService;journal:AttentionJournal};replacements?:{service:MaterialReplacements;journal:ReplacementJournal};claimInterventions?:{service:ClaimInterventions;journal:InterventionJournal};claimsService?:WarrantyClaims;claimJournal?:ClaimJournal; onCreateBusiness?:()=>void; businessSetup?:BusinessSetupService;sectorJournal?:SetupJournal<SectorChange>; teamService:WorkerTeamService;teamDrafts:TeamDrafts; noticeService:CompletionNoticeService; historyService:MessageHistoryService; settingsService:BusinessSettingsService;settingsDrafts:SettingsDrafts; coverService:VehicleCovers; coverDrafts:CoverDrafts; recordService:CustomerRecords; recordDrafts:RecordDrafts; supplyService: SupplyCatalog; supplyDrafts: SupplyDraftStore; catalogService: ServiceCatalog; catalogDrafts: CatalogDraftStore; mediaService: JobMediaService; mediaRuntime: MediaRuntime; paymentWriter: SupabasePayments; paymentDrafts: PaymentDraftStore; followupWriter: SupabaseFollowup; followupDrafts: FollowupDraftStore; itemWriter: SupabaseJobItems; itemDrafts: JobItemDraftStore; serviceDrafts: ServiceEditDraftStore; materialDrafts: MaterialEditDraftStore; reader: WorkshopReader; receiver: SupabaseReceptionService; drafts: DraftStore; actorId: string; signOut: () => Promise<void> };
type Context = {subscriptions?:{service:Subscriptions;journal:SubscriptionJournal;checkout?:CheckoutInvoker}; trackingService?:CustomerTracking;estimates?:{service:JobEstimates;journal:EstimateJournal};report?:BusinessReport;attention?:{service:AttentionService;journal:AttentionJournal};replacements?:{service:MaterialReplacements;journal:ReplacementJournal};claimInterventions?:{service:ClaimInterventions;journal:InterventionJournal};claimsService?:WarrantyClaims;claimJournal?:ClaimJournal;businessSetup?:BusinessSetupService;sectorJournal?:SetupJournal<SectorChange>; teamService:WorkerTeamService;teamDrafts:TeamDrafts; noticeService:CompletionNoticeService; historyService:MessageHistoryService; settingsService:BusinessSettingsService;settingsDrafts:SettingsDrafts; coverService:VehicleCovers; coverDrafts:CoverDrafts; recordService:CustomerRecords; recordDrafts:RecordDrafts; supplyService: SupplyCatalog; supplyDrafts: SupplyDraftStore; catalogService: ServiceCatalog; catalogDrafts: CatalogDraftStore; mediaService: JobMediaService; mediaRuntime: MediaRuntime; paymentWriter: SupabasePayments; paymentDrafts: PaymentDraftStore; followupWriter: SupabaseFollowup; followupDrafts: FollowupDraftStore; itemWriter: SupabaseJobItems; itemDrafts: JobItemDraftStore; serviceDrafts: ServiceEditDraftStore; materialDrafts: MaterialEditDraftStore; receiver: SupabaseReceptionService; drafts: DraftStore; reader: WorkshopReader; actorId: string; workshop: WorkshopAccess;
  locations?:{service:BusinessLocations;journal:SetupJournal<LocationRequest>};onCreateBusiness?:()=>void;account: AccountAccess; resetAccess: () => void; logout: () => void; leaving: boolean };
const WorkshopContext = createContext<Context | null>(null);
function useWorkshop() { const context = useContext(WorkshopContext); if (!context) throw new Error('Workshop context required'); return context; }

export function WorkshopApp(props: WorkshopProps & {locations?:{service:BusinessLocations;journal:SetupJournal<LocationRequest>}}) {
  useVolatileDraftUnload(props.settingsDrafts,props.drafts);
  return <NavigationContainer theme={navigationTheme} documentTitle={{formatter:workshopDocumentTitle}}>
    <WorkshopAccessGate {...props} />
  </NavigationContainer>;
}
function WorkshopAccessGate({ locations,subscriptions,trackingService,estimates,report,attention,replacements,claimInterventions,claimsService,claimJournal,onCreateBusiness,businessSetup,sectorJournal,teamService,teamDrafts,noticeService,historyService,settingsService,settingsDrafts,coverService,coverDrafts,recordService,recordDrafts,supplyService, supplyDrafts, catalogService, catalogDrafts, mediaService, mediaRuntime, paymentWriter, paymentDrafts, followupWriter, followupDrafts, reader, receiver, drafts, itemWriter, itemDrafts, serviceDrafts, materialDrafts, actorId, signOut }: WorkshopProps & {locations?:{service:BusinessLocations;journal:SetupJournal<LocationRequest>}}) {
  const load = useCallback((signal: AbortSignal) => reader.access(actorId, signal), [actorId, reader]);
  const resource = useRemoteResource(load, false);
  const [selected, setSelected] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const logoutLock = useRef(false);
  const [logoutError, setLogoutError] = useState('');
  const logoutErrorId=useId(),logoutOrigin=useRef<Element|null>(null);
  useEffect(()=>{if(logoutError&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(logoutErrorId),logoutOrigin.current,document);},[logoutError,logoutErrorId]);
  const [logoutConfirmation, setLogoutConfirmation] = useState(false);
  // Logout errors belong to the existing Auth boundary; no raw provider errors here.
  const logout = async () => {
    if (logoutLock.current) return;
    logoutLock.current = true; setLeaving(true); setLogoutError('');
    try { await signOut(); } catch { setLogoutError('No se pudo cerrar sesión. Intenta de nuevo.'); }
    finally { logoutLock.current = false; setLeaving(false); }
  };
  const requestLogout=()=>{if(Platform.OS==='web')logoutOrigin.current=document.activeElement;if(hasSettingsCopies(settingsDrafts)||hasReceptionCopies(drafts)){setLogoutConfirmation(true);return;}void logout();};
  const logoutDialog=<Portal><Dialog visible={logoutConfirmation} onDismiss={()=>setLogoutConfirmation(false)}><Dialog.Title>Hay un borrador sin guardar</Dialog.Title><Dialog.Content><Text>La copia está solo en memoria y podría perderse al cerrar sesión. Vuelve al negocio correspondiente para revisarla o copiarla antes de salir.</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setLogoutConfirmation(false)}>Conservar sesión</ActionButton><ActionButton onPress={()=>{setLogoutConfirmation(false);void logout();}}>Cerrar sesión de todos modos</ActionButton></Dialog.Actions></Dialog></Portal>;
  const resetAccess = () => { setSelected(null); resource.retry(); };
  const account = resource.loading ? undefined : resource.data;
  const workshop = account?.workshops.length === 1 ? account.workshops[0] : account?.workshops.find(w => w.id === selected);
  // A successful changed access list removes an unauthorized selected workshop.
  useEffect(() => { if (account && selected && !account.workshops.some(w => w.id === selected)) setSelected(null); }, [account, selected]);
  if (!account || !workshop) return <><WorkshopAccessSelector account={account} loading={resource.loading} accessError={resource.error} logoutError={logoutError} logoutErrorId={logoutErrorId} leaving={leaving} onRetryAccess={resource.retry} onSelect={setSelected} onCreateBusiness={onCreateBusiness} onLogout={requestLogout}/>{logoutDialog}</>;
  return <BusinessVocabularyContext.Provider value={workshop.sector??'automotive'}><WorkshopContext.Provider value={{ locations,onCreateBusiness,subscriptions,trackingService,estimates,report,attention,replacements,claimInterventions,claimsService,claimJournal,businessSetup,sectorJournal,teamService,teamDrafts,noticeService,historyService,settingsService,settingsDrafts,coverService,coverDrafts,recordService,recordDrafts,supplyService, supplyDrafts, catalogService, catalogDrafts, mediaService, mediaRuntime, paymentWriter, paymentDrafts, followupWriter, followupDrafts, itemWriter, itemDrafts, serviceDrafts, materialDrafts, reader, receiver, drafts, actorId, workshop, account, resetAccess, logout: requestLogout, leaving }}>
    {logoutError ? <View nativeID={logoutErrorId} accessibilityLabel={logoutError} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={logoutError} /></View> : null}
    {logoutDialog}
    <Stack.Navigator key={actorId + ':' + workshop.id} initialRouteName="Home" screenOptions={{ ...navigationHeader, animation: 'slide_from_right' }}>
      <Stack.Screen name="Customers" component={RealCustomersScreen} options={{title:"Clientes y equipos"}} />
      <Stack.Screen name="Customer" component={RealCustomerScreen} options={{title:"Ficha del cliente"}} />
      <Stack.Screen name="History" component={RealHistoryScreen} options={{title:"Historial de trabajos"}} />
      <Stack.Screen name="Inbox" component={RealAttentionScreen} options={{title:"Avisos y recordatorios"}} />
      <Stack.Screen name="Home" component={RealHomeScreen} options={{ title: 'Inicio' }} />
      <Stack.Screen name="Jobs" component={RealJobsScreen} options={{ title: 'Trabajos' }} />
      <Stack.Screen name="Receive" component={RealReceiveScreen} options={{ title: 'Nuevo trabajo' }} />
      <Stack.Screen name="Supplies" component={RealSupplyScreen} options={({route})=>({title:route.params.kind==='store'?'Tiendas':'Refacciones'})} />
      <Stack.Screen name="Catalog" component={RealCatalogScreen} options={{ title: 'Catálogo' }} />
      <Stack.Screen name="Team" component={RealTeamScreen} options={{title:"Equipo del negocio"}} />
      <Stack.Screen name="Subscription" component={RealSubscriptionScreen} options={{title:"Mi suscripción"}} />
      <Stack.Screen name="Locations" component={RealLocationsScreen} options={{title:"Mis locales"}} />
      <Stack.Screen name="Settings" component={RealSettingsScreen} options={{title:"Ajustes del negocio"}} />
      <Stack.Screen name="Message" component={RealMessageScreen} options={{title:"Mensaje al cliente"}} />
      <Stack.Screen name="Detail" component={RealDetailScreen} options={{ title: 'Detalle del trabajo' }} />
    </Stack.Navigator>
  </WorkshopContext.Provider></BusinessVocabularyContext.Provider>;
}
function WorkshopMenu({ headingId,prominent,title,subtitle,onLocations,onSubscription,onTeam,onSettings,onCustomers,onCatalog,onSupplies }: {headingId?:string;prominent?:boolean;title?:string;subtitle?:string;onLocations:()=>void;onSubscription:()=>void; onTeam:()=>void;onSettings:()=>void;onCustomers:()=>void; onCatalog: () => void;onSupplies:(kind:'store'|'material')=>void }) {
  const { locations,onCreateBusiness,subscriptions,account, workshop, resetAccess, logout, leaving } = useWorkshop();
  const [open, setOpen] = useState(false);
  const { height } = useWindowDimensions();
  const choose = (action: () => void) => { if (!open) return; setOpen(false); action(); };
  const entry = (title: string, icon: string, action: () => void, disabled = false) => <List.Item key={title}
    title={title} titleNumberOfLines={2} accessibilityLabel={title} accessibilityRole="button" disabled={disabled || !open}
    accessibilityState={{ disabled: disabled || !open }} onPress={() => choose(action)} left={props => <List.Icon {...props} icon={icon} />} />;
  return <>
    <SectionHeading title={title??workshop.name} headingId={headingId} prominent={prominent} subtitle={subtitle??(account.profile.name + ' · ' + (workshop.role === 'owner' ? 'Propietario' : 'Operador'))}
      action={<ActionButton mode="outlined" icon="menu" accessibilityLabel="Abrir menú del negocio" accessibilityState={{expanded:open}} onPress={() => setOpen(true)}>Menú</ActionButton>} />
    <Portal><Dialog visible={open} onDismiss={() => setOpen(false)}>
      <Dialog.Title>Menú del negocio</Dialog.Title>
      <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:Math.min(layout.menuHeight, height * 0.5)}}>
        <List.Section title="Clientes y catálogos">
          {entry('Clientes y equipos', 'account-group-outline', onCustomers)}
          {entry('Catálogo de servicios', 'book-open-variant', onCatalog)}
          {entry('Tiendas', 'store-outline', () => onSupplies('store'))}
          {entry('Refacciones', 'package-variant-closed', () => onSupplies('material'))}
        </List.Section>
        <List.Section title={workshop.role === 'owner' ? 'Administración' : 'Datos del negocio'}>
          {workshop.role === 'owner' ? entry('Equipo del negocio', 'account-multiple-outline', onTeam) : null}
          {subscriptions && workshop.role === 'owner' ? entry('Mi suscripción', 'credit-card-outline', onSubscription) : null}
          {locations && workshop.role === 'owner' ? entry('Mis locales', 'store-marker-outline', onLocations) : null}
          {entry('Ajustes del negocio', 'cog-outline', onSettings)}
        </List.Section>
        <List.Section title="Mi acceso">
          {account.workshops.length > 1 ? entry('Cambiar negocio o local', 'swap-horizontal', resetAccess) : null}
          {onCreateBusiness && !account.workshops.some(w => w.role === 'owner') ? entry('Configurar mi negocio', 'store-plus-outline', onCreateBusiness) : null}
          {entry('Actualizar accesos', 'account-check-outline', resetAccess)}
          {entry(leaving ? 'Cerrando sesión…' : 'Cerrar sesión', 'logout', logout, leaving)}
        </List.Section>
      </ScrollView></Dialog.ScrollArea>
      <Dialog.Actions><ActionButton onPress={() => setOpen(false)}>Cerrar menú</ActionButton></Dialog.Actions>
    </Dialog></Portal>
  </>;
}
function RealAttentionScreen({route,navigation}:NativeStackScreenProps<Routes,'Inbox'>){const {attention,actorId,workshop}=useWorkshop();return attention?<AttentionScreen key={actorId+':'+workshop.id+':'+(route.params?.jobId??'inbox')} service={attention.service} journal={attention.journal} scope={{actorId,businessId:workshop.id}} jobId={route.params?.jobId} onOpen={jobId=>navigation.push('Detail',{jobId})}/>:<Page><Text>Los avisos no están disponibles.</Text></Page>;}
function useRefreshButtonFocus(loading: boolean) {
  const buttonRef=useRef<View>(null);
  const pending=useRef(false);
  useFocusEffect(useCallback(()=>()=>{pending.current=false;},[]));
  const capture=()=>{
    if(Platform.OS!=='web')return;
    const button=buttonRef.current as unknown;
    pending.current=button instanceof HTMLElement && button.contains(document.activeElement);
  };
  useEffect(()=>{
    if(loading || !pending.current)return;
    pending.current=false;
    const button=buttonRef.current as unknown;
    // A disabled host loses keyboard focus. Never override a later user selection.
    if(Platform.OS==='web' && document.activeElement===document.body && button instanceof HTMLElement && button.isConnected && button.getClientRects().length && !button.hasAttribute('disabled'))button.focus();
  },[loading]);
  return {buttonRef,capture};
}
function RealHomeScreen({ navigation }: NativeStackScreenProps<Routes, 'Home'>) {
  const headingId=useRouteHeading();
    const { estimates,report,coverService,mediaService,reader, actorId, workshop } = useWorkshop();
  const [cursors, setCursors] = useState<(HomeCursor | null)[]>([null]);
  const cursor = cursors.at(-1) ?? null;
  const load = useCallback((signal: AbortSignal) => reader.home(actorId, workshop.id, cursor, signal), [actorId, workshop.id, reader, cursor]);
  const resource = useRemoteResource(load);
  const refreshFocus=useRefreshButtonFocus(resource.loading);
  useRefreshOnFocus(resource.retry);
  const covers=useCoverBatch(coverService,actorId,workshop.id,resource.data?.items.map(i=>i.vehicle.id)??[]);
  const theme = useTheme();
  const refresh = () => { if (cursors.length > 1) setCursors([null]); else resource.retry(); };
  const data = resource.data;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <FlatList data={data?.items ?? []} keyExtractor={item => item.job.id} contentContainerStyle={[styles.content, styles.workspace]}
      refreshing={resource.loading} onRefresh={refresh}
      ListHeaderComponent={<View style={homeJobsVisual.dashboard}>
        <PhotoQueryState error={covers.error} loading={covers.loading} onRetry={covers.retry} headingId={headingId}/>
        <WorkSurface style={[homeJobsVisual.hero,{backgroundColor:theme.colors.primaryContainer,borderColor:theme.colors.primaryContainer}]}>
          <WorkshopMenu prominent headingId={headingId} onLocations={()=>navigation.navigate('Locations')} onSubscription={()=>navigation.navigate('Subscription')} onTeam={()=>navigation.navigate('Team')} onSettings={()=>navigation.navigate('Settings')} onCustomers={()=>navigation.navigate('Customers')} onCatalog={() => navigation.navigate('Catalog')} onSupplies={kind=>navigation.navigate('Supplies',{kind})} />
          <View style={styles.gap}>
            <ActionButton mode="contained" icon="plus" onPress={() => navigation.navigate('Receive')}>Nuevo trabajo</ActionButton>
            <ActionButton mode="outlined" onPress={() => navigation.navigate('Jobs', { status: undefined })}>Ver todos los trabajos</ActionButton>
          </View>
        </WorkSurface>
        <DataState loading={resource.loading && !data} error={resource.error} onRetry={refresh} />
        {data ? <>
          {resource.error ? <Text>Datos de la última consulta. Actualiza para obtener información vigente.</Text> : null}
          <SectionHeading title="Por atender" subtitle={data.priority_count ? data.priority_count + (data.priority_count === 1 ? ' trabajo' : ' trabajos') + (cursors.length > 1 ? ' · Página ' + cursors.length : '') : undefined} />
        </> : null}
      </View>}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item, index }) => <WorkReveal delay={Math.min(index, 6) * motion.staggerMs}><JobListRecord cover={<VehiclePhoto media={covers.cover(item.vehicle.id)?.media} loading={covers.loading} service={mediaService} actorId={actorId} businessId={workshop.id} label={item.vehicle.description} compact/>} detail={item} timezone={workshop.timezone} priorityDay={data?.day}
        onOpen={() => navigation.navigate('Detail', { jobId: item.job.id })} /></WorkReveal>}
      ListEmptyComponent={!resource.loading && !resource.error && data ? data.total === 0
        ? <DataState empty="Aún no hay trabajos registrados. Registra el primero para comenzar." />
        : data.priority_count === 0 ? <HomePriorityEmpty />
        : <DataState empty="No hay prioridades en esta página. Actualiza el inicio." /> : null}
      ListFooterComponent={<View style={homeJobsVisual.dashboard}>{(cursors.length > 1 || data?.next_cursor) ? <View style={styles.row}>
        {cursors.length > 1 ? <ActionButton disabled={resource.loading} onPress={() => setCursors(values => values.slice(0, -1))}>Anterior</ActionButton> : null}
        {data?.next_cursor ? <ActionButton disabled={resource.loading || !!resource.error}
          onPress={() => setCursors(values => values.at(-1) === cursor ? [...values, data.next_cursor] : values)}>Siguientes prioridades</ActionButton> : null}
      </View> : null}
        {data ? <View style={styles.gap}>
          <SectionHeading title="Estado de los trabajos" subtitle={data.day + ' · ' + data.total + (data.total === 1 ? ' trabajo registrado' : ' trabajos registrados')}
            action={Platform.OS==='web'?<ActionButton icon="refresh" touchableRef={refreshFocus.buttonRef} loading={resource.loading} onPress={()=>{refreshFocus.capture();refresh();}}>Actualizar inicio</ActionButton>:undefined} />
          <HomeStatusSummary counts={data.counts} onSelect={status => navigation.navigate('Jobs', { status })} />

        </View> : null}
        <List.Item title="Avisos y recordatorios" titleNumberOfLines={0} accessibilityRole="button"
          onPress={()=>navigation.navigate('Inbox')} left={props => <List.Icon {...props} icon="bell-outline" />}
          right={props => <List.Icon {...props} icon="chevron-right" />} style={[homeJobsVisual.shortcut,{borderColor:theme.colors.outlineVariant}]} />
        <Accordion title="Resumen y reportes" left={props => <List.Icon {...props} icon="chart-box-outline" />}>
          <View style={styles.gap}>
            {report?<BusinessReportPanel service={report} actorId={actorId} businessId={workshop.id} owner={workshop.role==='owner'} timezone={workshop.timezone}/>:null}
          {estimates&&workshop.role==='owner'?<PeriodReportPanel key={'period:'+actorId+':'+workshop.id} service={estimates.service} reader={reader} actorId={actorId} businessId={workshop.id} timezone={workshop.timezone}/>:null}</View>
        </Accordion>
      </View>} />
  </SafeAreaView>;
}
function RealJobsScreen(props: NativeStackScreenProps<Routes, 'Jobs'>) {
  return <RealJobsList {...props} />;
}
function RealJobsList({ navigation, route }: NativeStackScreenProps<Routes, 'Jobs'>) {
  const headingId=useRouteHeading();
  const { report,coverService,mediaService,reader, actorId, workshop } = useWorkshop();
  const [cursors, setCursors] = useState<JobPage['next_cursor'][]>([null]);
  const [input,setInput]=useState(''),[term,setTerm]=useState('');
  const searchInput=useRef<ComponentRef<typeof SearchInput>>(null);
  const allFilter=useRef<{focus:()=>void}>(null);
  const clearSearch=()=>{setInput('');setTerm('');setCursors([null]);if(Platform.OS==='web')searchInput.current?.focus();};
  const showAll=()=>{navigation.setParams({status:undefined});if(Platform.OS==='web')allFilter.current?.focus();};
  const applySearch=()=>{setTerm(input.trim());setCursors([null]);};
  const [pageStatus,setPageStatus]=useState(route.params?.status);
  // Reset pagination in the same render as a changed filter, without losing the search.
  if(pageStatus!==route.params?.status){setPageStatus(route.params?.status);setCursors([null]);}
  const cursor = pageStatus===route.params?.status?cursors.at(-1)??null:null;
  const load = useCallback((signal: AbortSignal) => term?reader.searchJobs(actorId,workshop.id,term,cursor,signal,route.params?.status):reader.list(actorId, workshop.id, cursor, signal, route.params?.status), [actorId, cursor, reader, workshop.id, route.params?.status,term]);
  const resource = useRemoteResource(load);
  const refreshFocus=useRefreshButtonFocus(resource.loading);
  useRefreshOnFocus(resource.retry);
  const covers=useCoverBatch(coverService,actorId,workshop.id,resource.data?.items.map(i=>i.vehicle.id)??[]);
  const finances=useJobFinancialBatch(reader,actorId,workshop.id,resource.loading||resource.error?[]:resource.data?.items.map(i=>({id:i.job.id,version:i.job.version,status:i.job.status}))??[]);
  const theme = useTheme();
  const refresh = () => { if (cursors.length > 1) setCursors([null]); else resource.retry(); };
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
    <FlatList data={resource.data?.items ?? []} keyExtractor={item => item.job.id} contentContainerStyle={[styles.content, styles.workspace]}
      refreshing={resource.loading} onRefresh={refresh}
      ListHeaderComponent={<View style={homeJobsVisual.dashboard}>
        <PhotoQueryState error={covers.error} loading={covers.loading} onRetry={covers.retry} headingId={headingId}/>
        <WorkMasthead label={workshop.name}><WorkshopMenu title="Trabajos" prominent headingId={headingId}
          subtitle={(route.params?.status ? statusLabels[route.params.status] : 'Todos los estados') + (cursors.length > 1 ? ' · Página ' + cursors.length : '')}
          onLocations={()=>navigation.navigate('Locations')} onSubscription={()=>navigation.navigate('Subscription')} onTeam={()=>navigation.navigate('Team')} onSettings={()=>navigation.navigate('Settings')} onCustomers={()=>navigation.navigate('Customers')} onCatalog={() => navigation.navigate('Catalog')} onSupplies={kind=>navigation.navigate('Supplies',{kind})} />
          <ActionButton mode="contained" icon="plus" onPress={() => navigation.navigate('Receive')}>Nuevo trabajo</ActionButton>
        </WorkMasthead>
        <WorkSurface style={homeJobsVisual.controls}>
          {Platform.OS==='web'?<View style={homeJobsVisual.filterHeading}><Text variant="labelLarge">Buscar y filtrar</Text>
            <ActionButton icon="refresh" touchableRef={refreshFocus.buttonRef} onPress={()=>{refreshFocus.capture();refresh();}} loading={resource.loading}>Actualizar trabajos</ActionButton></View>:null}
          <View style={homeJobsVisual.actions}>
          <SearchInput ref={searchInput} style={{flexGrow:1,flexShrink:1,flexBasis:184,minWidth:0}} placeholder="Buscar trabajos" accessibilityLabel="Buscar trabajos por cliente, equipo o identificación" searchAccessibilityLabel="Buscar trabajos" clearAccessibilityLabel="Limpiar búsqueda" maxLength={200} returnKeyType="search" value={input} onChangeText={setInput} onIconPress={applySearch} onSubmitEditing={applySearch} onClearIconPress={clearSearch}/>
          </View>
          {/* One swipeable row of filters on phones instead of three wrapped lines. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={homeJobsVisual.filters}>
          <SelectionButton compact buttonRef={allFilter} label="Todos" selected={!route.params?.status} onPress={() => navigation.setParams({ status: undefined })} />
          {homeStatuses.map(status => <SelectionButton compact key={status} label={statusLabels[status]}
            selected={route.params?.status === status} onPress={() => navigation.setParams({ status })} />)}
          </ScrollView>
        </WorkSurface>
        <AttentionReadState headingId={headingId} error={resource.error} onRetry={resource.retry}
          loading={resource.loading && !resource.data} retryPending={resource.loading && !!resource.data} />
        <DataState error={finances.error} onRetry={refresh} />
      </View>}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      renderItem={({ item, index }) => <WorkReveal delay={Math.min(index, 6) * motion.staggerMs}><JobListRecord cover={<VehiclePhoto media={covers.cover(item.vehicle.id)?.media} loading={covers.loading} service={mediaService} actorId={actorId} businessId={workshop.id} label={item.vehicle.description} compact/>} detail={item} timezone={workshop.timezone}
        financial={<JobFinancialLabel summary={finances.summary(item.job.id)}/>}
        onOpen={() => navigation.navigate('Detail', { jobId: item.job.id })} /></WorkReveal>}
      ListEmptyComponent={!resource.loading && !resource.error ? <View style={styles.gap}>
        <DataState empty={term?'No hay trabajos que coincidan con la búsqueda y el estado seleccionado.':route.params?.status?`No hay trabajos en estado ${statusLabels[route.params.status].toLowerCase()} en esta página.`:'Aún no hay trabajos registrados en esta página.'} />
        <View style={styles.row}>
          {term?<ActionButton onPress={clearSearch}>Limpiar búsqueda</ActionButton>:null}
          {route.params?.status?<ActionButton onPress={showAll}>Ver todos los estados</ActionButton>:null}
        </View>
      </View> : null}
      ListFooterComponent={<View style={styles.row}>
        {cursors.length > 1 ? <ActionButton disabled={resource.loading} onPress={() => setCursors(values => values.slice(0, -1))}>Anterior</ActionButton> : null}
        {resource.data?.next_cursor ? <ActionButton disabled={resource.loading || !!resource.error}
          onPress={() => setCursors(values => values.at(-1) === cursor ? [...values, resource.data!.next_cursor] : values)}>Siguientes trabajos</ActionButton> : null}
      </View>} />
  </SafeAreaView>;
}
function RealDetailScreen({ route,navigation }: NativeStackScreenProps<Routes, 'Detail'>) {
  const detailHeadingId=useId(),detailFocusPending=useRef(false),detailRouteActive=useRef(false);
  useFocusEffect(useCallback(()=>{detailRouteActive.current=true;detailFocusPending.current=true;
    if(Platform.OS==='web'){const heading=document.getElementById(detailHeadingId);if(heading){detailFocusPending.current=false;if(document.activeElement===document.body)heading.focus();}}
    return()=>{detailRouteActive.current=false;detailFocusPending.current=false;};},[detailHeadingId]));
  const { trackingService,estimates,attention,replacements,claimInterventions,claimsService,claimJournal,supplyService, mediaService, mediaRuntime, paymentWriter, paymentDrafts, reader, actorId, workshop, itemWriter, itemDrafts, serviceDrafts, materialDrafts, followupWriter, followupDrafts } = useWorkshop();
  const [followup, setFollowup] = useState<FollowupState | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary | null>(null);
  const [warrantyItems, setWarrantyItems] = useState<WarrantyItemsSnapshot | null>(null);
  const load = useCallback((signal: AbortSignal) => reader.detail(actorId, workshop.id, route.params.jobId, signal), [actorId, reader, route.params.jobId, workshop.id]);
  const resource = useRemoteResource(load);
  useRefreshOnFocus(resource.retry);
  const detail = resource.data;
  useEffect(()=>{if(!detail||!detailRouteActive.current||!detailFocusPending.current)return;detailFocusPending.current=false;
    if(Platform.OS==='web'&&document.activeElement===document.body)document.getElementById(detailHeadingId)?.focus();
  },[detail,detailHeadingId]);
  const currentSummary = detail && paymentSummary?.job_id === detail.job.id && paymentSummary.job_version === detail.job.version
    && paymentSummary.status === detail.job.status ? paymentSummary : null;
  const currentWarranty = detail && warrantyItems?.jobId === detail.job.id && warrantyItems.jobVersion === detail.job.version ? warrantyItems : null;
  return <DetailCopyGuard key={JSON.stringify([actorId,workshop.id,route.params.jobId])} focusReturnId={detailHeadingId}><Page variant="workspace">
    <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry} />
    <DetailRecoveredCopies visible={!!detail} focusReturnId={detailHeadingId}/>
    {detail ? <>
      <DetailIdentity equipment={detail.vehicle.description} customer={detail.customer.name} jobId={detail.job.id}
          status={detail.job.status} receivedAt={detail.job.created_at} timezone={workshop.timezone} headingId={detailHeadingId} />
      <View style={detailVisual.operational}>
        <View style={detailVisual.followupColumn}>
          <FollowupPanel key={'followup:' + actorId + ':' + workshop.id + ':' + detail.job.id} reader={reader} writer={followupWriter} drafts={followupDrafts}
        scope={{ actorId, businessId: workshop.id, jobId: detail.job.id }} timezone={workshop.timezone} jobVersion={detail.job.version} jobLabel={detail.vehicle.description + ' · ' + detail.customer.name} onSaved={resource.retry} onState={setFollowup} />
        </View>
        <View style={detailVisual.supportColumn}>
          <MoneyOverview summary={currentSummary} />
          <WorkSurface style={detailVisual.actions}>
            <Text variant="labelLarge">Comunicación y avisos</Text>
            <ActionButton icon="message-text" accessibilityLabel={detail.job.status==='completed'?'Revisar aviso de terminación':'Mensaje al cliente'} onPress={()=>navigation.navigate('Message',{jobId:detail.job.id})}>{detail.job.status==='completed'?'Aviso de terminación':'Mensaje al cliente'}</ActionButton>
      {attention?<ActionButton icon="bell-plus-outline" onPress={()=>navigation.navigate('Inbox',{jobId:detail.job.id})}>Agregar recordatorio</ActionButton>:null}
          </WorkSurface>
        </View>
      </View>
      <DetailWorkspace>{ {
        work: <>
          <DiagnosisPanel key={'diagnosis:'+actorId+':'+workshop.id+':'+detail.job.id} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} job={detail.job} onSaved={resource.retry}/>
      <JobItemsPanel supplyService={supplyService} key={actorId + ':' + workshop.id + ':' + detail.job.id} reader={reader} writer={itemWriter} drafts={itemDrafts} serviceDrafts={serviceDrafts} materialDrafts={materialDrafts}
        scope={{ actorId, businessId: workshop.id, jobId: detail.job.id }} jobVersion={detail.job.version} owner={workshop.role === 'owner'}
        deliveredOn={followup?.job_id === detail.job.id ? followup.delivered_on : null}
        deliveryReady={followup?.job_id===detail.job.id} timezone={workshop.timezone} cancelled={detail.job.status==='cancelled'}
        closed={['delivered','cancelled'].includes(detail.job.status)} onSaved={resource.retry} onWarrantyItems={setWarrantyItems} />
</>,
        payments: <>
          <PaymentsPanel key={'payments:'+actorId+':'+workshop.id+':'+detail.job.id} reader={reader} writer={paymentWriter} drafts={paymentDrafts}
        scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} owner={workshop.role==='owner'} timezone={workshop.timezone} jobVersion={detail.job.version} onSaved={resource.retry} onSummary={setPaymentSummary}/>
      {estimates?<JobEstimatesPanel key={'estimates:'+actorId+':'+workshop.id+':'+detail.job.id} service={estimates.service} journal={estimates.journal} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} workshop={workshop.name} owner={workshop.role==='owner'} closed={['delivered','cancelled'].includes(detail.job.status)} jobVersion={detail.job.version} timezone={workshop.timezone} onSaved={resource.retry}/>:null}
</>,
        media: <>
      <Section title="Documentos para el cliente">
        <JobDocumentButton key={'receipt:'+actorId+':'+workshop.id+':'+detail.job.id} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} workshop={workshop.name} kind="recepcion"/>
        {detail.job.status==='delivered'?<JobDocumentButton key={'delivery:'+actorId+':'+workshop.id+':'+detail.job.id} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} workshop={workshop.name} kind="entrega"/>:null}
      </Section>
          <JobMediaPanel key={"media:"+actorId+":"+workshop.id+":"+detail.job.id} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} service={mediaService} runtime={mediaRuntime} />
      {trackingService&&workshop.role==='owner'?<CustomerTrackingPanel key={'tracking:'+actorId+':'+workshop.id+':'+detail.job.id} service={trackingService} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} jobVersion={detail.job.version} asset={detail.vehicle.description} cancelled={detail.job.status==='cancelled'}/>:null}
</>,
        warranty: <>
      <WarrantyPanel items={currentWarranty?.items ?? []} available={!!currentWarranty} timezone={workshop.timezone}
        deliveredOn={followup?.job_id === detail.job.id ? followup.delivered_on : null}
        deliveryReady={followup?.job_id === detail.job.id} cancelled={detail.job.status === 'cancelled'} />
      {replacements&&claimInterventions&&claimsService?<MaterialReplacementsPanel key={'replacements:'+actorId+':'+workshop.id+':'+detail.job.id} service={replacements.service} journal={replacements.journal} interventions={claimInterventions.service} claims={claimsService} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}}/>:null}
      {claimsService&&claimInterventions?<ClaimInterventionsPanel key={'interventions:'+actorId+':'+workshop.id+':'+detail.job.id} service={claimInterventions.service} journal={claimInterventions.journal} claims={claimsService} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} onOpen={jobId=>navigation.push('Detail',{jobId})}/>:null}
      {claimsService&&claimJournal?<WarrantyClaimsPanel key={'claims:'+actorId+':'+workshop.id+':'+detail.job.id} service={claimsService} journal={claimJournal} reader={reader} scope={{actorId,businessId:workshop.id,jobId:detail.job.id}} owner={workshop.role==='owner'}/>:null}
</>,
        record: <>
          <Section title="Cliente"><ActionButton icon="account-details" accessibilityLabel="Ver ficha y equipos del cliente" onPress={()=>navigation.navigate('Customer',{customerId:detail.customer.id})}>Ver cliente y equipos</ActionButton><Text variant="bodyLarge">{detail.customer.name}</Text><Text variant="bodyLarge">Teléfono: {detail.customer.phone ?? 'Sin registrar'}</Text>
        <Text variant="bodyLarge">Domicilio: {detail.customer.address ?? 'Sin registrar'}</Text>
        {detail.customer.internal_note ? <Text variant="bodyLarge">Nota interna: {detail.customer.internal_note}</Text> : null}</Section>
      <Section title={assetLabel(detail.vehicle)}><Text variant="bodyLarge">{detail.vehicle.description}</Text>{(detail.vehicle.asset_kind??'vehicle')==='vehicle'?<Text variant="bodySmall">Placa: {detail.vehicle.plate ?? 'Sin registrar'}</Text>:null}<Text variant="bodySmall">Serie / identificador: {detail.vehicle.serial_number??'Sin registrar'}</Text>
        <Text variant="bodySmall">Marca / modelo: {[detail.vehicle.brand, detail.vehicle.model].filter(Boolean).join(' / ') || 'Sin registrar'}</Text>
        {detail.vehicle.internal_note ? <Text variant="bodyLarge">Nota interna: {detail.vehicle.internal_note}</Text> : null}</Section>
      <Section title="Recepción"><Text variant="bodyLarge">{detail.job.intake_reason}</Text>
        <Text variant="bodyLarge">Nota interna: {detail.job.internal_note ?? 'Sin registrar'}</Text>
      </Section>
      <Section title="Historial">{detail.events.length ? detail.events.map(event => <Text key={event.id}>
        {event.event_type === 'job_received' ? 'Recepción registrada' : event.data.action === 'requested_service_added' ? 'Servicio solicitado agregado' : event.data.action === 'item_added' ? 'Concepto agregado' : event.data.action === 'service_updated' ? 'Servicio actualizado' : event.data.action === 'material_updated' ? 'Insumo actualizado' : event.data.action === 'payment_recorded' ? 'Pago registrado' : event.data.action === 'payment_voided' ? 'Registro de pago anulado' : event.data.action === 'status_changed' || event.data.action === 'estimate_changed' ? followupHistory(event) : 'Datos actualizados'} · {workshopDate(event.occurred_at, workshop.timezone)}
        {' · Usuario ' + shortId(event.actor_user_id)}{event.reason ? ' · ' + event.reason : ''}</Text>) : <Text>Sin eventos registrados.</Text>}</Section>
</>,
      } }</DetailWorkspace>
    </> : null}
  </Page></DetailCopyGuard>;
}

function useSearchDelay(value: string) {
  const [term, setTerm] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setTerm(value), 300); return () => clearTimeout(timer); }, [value]);
  return term;
}
function RealReceiveScreen({ navigation }: NativeStackScreenProps<Routes, 'Receive'>) {
  const { reader, receiver, drafts, actorId, workshop } = useWorkshop();
  const session = useMemo(() => ({ actor_id: actorId, business_id: workshop.id }), [actorId, workshop.id]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const customerTerm = useSearchDelay(customerSearch);
  const loadCustomers = useCallback((signal: AbortSignal) => reader.customers(actorId, workshop.id, customerTerm, signal), [reader, actorId, workshop.id, customerTerm]);
  const loadVehicles = useCallback(async (signal: AbortSignal) => selectedCustomerId ? reader.vehicles(actorId, workshop.id, '', signal, selectedCustomerId) : { items: [], truncated: false }, [reader, actorId, workshop.id, selectedCustomerId]);
  const customers = useRemoteResource(loadCustomers, false), vehicles = useRemoteResource(loadVehicles, false);
  const loadTemplates = useCallback((signal: AbortSignal) => reader.serviceTemplates(actorId, workshop.id, signal), [reader, actorId, workshop.id]);
  const templates = useRemoteResource(loadTemplates, false);
  const repository = useMemo(() => ({
    // Current lookup snapshots, not a synchronous remote repository.
    customers: () => customers.data?.items ?? [], vehicles: (_session: DemoSession, _term = '', customerId?: string) => (vehicles.data?.items ?? []).filter(v => !customerId || v.customer_id === customerId),
    receive: receiver.receive.bind(receiver),
  }), [customers.data, vehicles.data, receiver]);
  return <ReceptionForm navigation={navigation} repository={repository} drafts={drafts} session={session} uuid={randomUUID}
    services={{ templates: templates.data ?? [], loading: templates.loading, error: templates.error, retry: templates.retry }}
    lookup={{ customers: { ...customers, loading: customers.loading || customerSearch !== customerTerm, truncated: customers.data?.truncated },
      vehicles: { ...vehicles, customerId: selectedCustomerId, loading: vehicles.loading, truncated: vehicles.data?.truncated },
      customerSearch: setCustomerSearch, customerSelection: setSelectedCustomerId }} />;
}

function followupHistory(event: JobEvent) {
  const data = event.data as Record<string, unknown>;
  const before = data.before as Record<string, unknown> | undefined;
  const after = data.after as Record<string, unknown> | undefined;
  if (data.action === 'status_changed') {
    const label = (v: unknown) => typeof v === 'string' && Object.hasOwn(statusLabels, v) ? statusLabels[v as keyof typeof statusLabels] : 'Sin dato';
    return `Estado: ${label(before?.status)} → ${label(after?.status)}`;
  }
  const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : 'Sin fecha';
  return `Entrega estimada: ${date(before?.planned_delivery_date)} → ${date(after?.planned_delivery_date)}`;
}

function RealCatalogScreen() {
  const { catalogService, catalogDrafts, actorId, workshop } = useWorkshop();
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey(n => n + 1), []);
  useRefreshOnFocus(refresh);
  return <ServiceCatalogScreen key={actorId+':'+workshop.id} service={catalogService} drafts={catalogDrafts}
    scope={{actorId,businessId:workshop.id}} owner={workshop.role==='owner'} refreshKey={refreshKey}/>;
}

function RealSupplyScreen({route}:NativeStackScreenProps<Routes,'Supplies'>){
 const {supplyService,supplyDrafts,actorId,workshop}=useWorkshop();const [refreshKey,setRefreshKey]=useState(0);
 useRefreshOnFocus(useCallback(()=>setRefreshKey(n=>n+1),[]));
 return <SupplyCatalogScreen key={actorId+':'+workshop.id+':'+route.params.kind} service={supplyService} drafts={supplyDrafts} scope={{actorId,businessId:workshop.id,kind:route.params.kind}} owner={workshop.role==='owner'} refreshKey={refreshKey}/>;
}

function RealCustomersScreen({navigation}:NativeStackScreenProps<Routes,'Customers'>){
 const {reader,actorId,workshop}=useWorkshop();return <CustomersScreen reader={reader} actorId={actorId} businessId={workshop.id} onOpen={customerId=>navigation.navigate('Customer',{customerId})}/>;
}
function RealCustomerScreen({navigation,route}:NativeStackScreenProps<Routes,'Customer'>){
 const {coverService,coverDrafts,mediaService,reader,recordService,recordDrafts,actorId,workshop}=useWorkshop();return <CustomerProfileScreen timezone={workshop.timezone} coverService={coverService} coverDrafts={coverDrafts} mediaService={mediaService} onOpenJob={jobId=>navigation.navigate('Detail',{jobId})} key={actorId+':'+workshop.id+':'+route.params.customerId} reader={reader} service={recordService} drafts={recordDrafts} actorId={actorId} businessId={workshop.id} customerId={route.params.customerId} onHistory={vehicleId=>navigation.navigate('History',{customerId:route.params.customerId,vehicleId})}/>;
}
function RealHistoryScreen({navigation,route}:NativeStackScreenProps<Routes,'History'>){
 return <RealHistoryList key={route.params.customerId+':'+(route.params.vehicleId??'all')} navigation={navigation} route={route}/>;
}
function RealHistoryList({navigation,route}:NativeStackScreenProps<Routes,'History'>){
 const headingId=useRouteHeading();
 const {coverService,mediaService,reader,actorId,workshop}=useWorkshop();const [cursors,setCursors]=useState<JobPage['next_cursor'][]>([null]);const cursor=cursors.at(-1)??null;
 const load=useCallback((signal:AbortSignal)=>reader.list(actorId,workshop.id,cursor,signal,undefined,route.params),[reader,actorId,workshop.id,cursor,route.params]);const r=useRemoteResource(load);useRefreshOnFocus(r.retry);const theme=useTheme();const covers=useCoverBatch(coverService,actorId,workshop.id,r.data?.items.map(i=>i.vehicle.id)??[]);
 return <SafeAreaView edges={['left','right','bottom']} style={{flex:1,backgroundColor:theme.colors.background}}><FlatList data={r.loading||r.error?[]:r.data?.items??[]} keyExtractor={i=>i.job.id} contentContainerStyle={[styles.content, styles.workspace]}
 ListHeaderComponent={<View style={styles.gap}><WorkMasthead label="HISTORIAL"><SectionHeading prominent headingId={headingId} title={route.params.vehicleId?'Trabajos de este equipo':'Trabajos del cliente'} subtitle={'Página '+cursors.length}/></WorkMasthead><PhotoQueryState error={covers.error} loading={covers.loading} onRetry={covers.retry} headingId={headingId}/><DataState loading={r.loading} error={r.error} onRetry={r.retry}/></View>}
 ItemSeparatorComponent={()=> <View style={styles.separator}/>} renderItem={({item})=><JobCard cover={<VehiclePhoto media={covers.cover(item.vehicle.id)?.media} loading={covers.loading} service={mediaService} actorId={actorId} businessId={workshop.id} label={item.vehicle.description} compact/>} detail={item} timezone={workshop.timezone} onOpen={()=>navigation.navigate('Detail',{jobId:item.job.id})}/>} ListEmptyComponent={!r.loading&&!r.error?<DataState empty="No hay trabajos en esta página."/>:null}
 ListFooterComponent={<View style={styles.row}>{cursors.length>1?<ActionButton disabled={r.loading} onPress={()=>setCursors(c=>c.slice(0,-1))}>Anterior</ActionButton>:null}{!r.loading&&!r.error&&r.data?.next_cursor?<ActionButton onPress={()=>setCursors(c=>[...c,r.data!.next_cursor])}>Siguientes trabajos</ActionButton>:null}</View>}/></SafeAreaView>;
}

function RealMessageScreen({route}:NativeStackScreenProps<Routes,'Message'>){
 const {noticeService,historyService,mediaService,settingsService,reader,actorId,workshop}=useWorkshop();return <CustomerMessageScreen noticeService={noticeService} historyService={historyService} mediaService={mediaService} settingsService={settingsService} key={actorId+':'+workshop.id+':'+route.params.jobId} reader={reader} scope={{actorId,businessId:workshop.id,jobId:route.params.jobId}} workshop={workshop.name} timezone={workshop.timezone}/>;
}

function RealSubscriptionScreen(){
 const {subscriptions,actorId,workshop}=useWorkshop();return subscriptions&&workshop.role==='owner'?<SubscriptionScreen key={actorId+':'+workshop.id} service={subscriptions.service} journal={subscriptions.journal} checkout={subscriptions.checkout} scope={{actorId,businessId:workshop.id}} timezone={workshop.timezone}/>:<Page><Text>Solo el propietario puede administrar la suscripción.</Text></Page>;
}

function RealLocationsScreen({navigation}:NativeStackScreenProps<Routes,'Locations'>){
 const {locations,actorId,workshop,resetAccess}=useWorkshop();return locations&&workshop.role==='owner'?<BusinessLocationsScreen key={actorId+':'+workshop.id} service={locations.service} journal={locations.journal} scope={{actorId,businessId:workshop.id}} timezone={workshop.timezone} sector={workshop.sector??'automotive'} onAccessChanged={resetAccess} onOpenSubscription={()=>navigation.navigate('Subscription')}/>:<Page><Text>Solo el propietario puede administrar locales.</Text></Page>;
}

function RealSettingsScreen(){
 const {settingsService,settingsDrafts,businessSetup,sectorJournal,actorId,workshop,resetAccess}=useWorkshop();return <BusinessSettingsScreen service={settingsService} drafts={settingsDrafts} scope={{actorId,businessId:workshop.id}} owner={workshop.role==='owner'}>{businessSetup&&sectorJournal?<BusinessSectorPanel service={businessSetup} journal={sectorJournal} actorId={actorId} businessId={workshop.id} owner={workshop.role==='owner'} onSaved={resetAccess}/>:null}</BusinessSettingsScreen>;
}

function RealTeamScreen(){const {locations,teamService,teamDrafts,actorId,workshop}=useWorkshop();return <TeamScreen key={actorId+':'+workshop.id} service={teamService} drafts={teamDrafts} scope={{actorId,businessId:workshop.id}} role={workshop.role} timezone={workshop.timezone} capacity={locations?.service}/>;}
