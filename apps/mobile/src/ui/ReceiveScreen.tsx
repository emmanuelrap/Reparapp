import { WorkFormActions, WorkMasthead, WorkSurface } from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';
import {focusAttentionFeedback} from './attention-feedback';
import {RetryFocus} from './retry-focus';
import { Accordion } from './Accordion';
import {draftSavedCopy} from './draft-storage-copy';
import {RadioItem} from './RadioItem';
import { Dialog } from './AppDialog';
import { FormStep } from './workspace';
import { FieldFeedback as HelperText, FieldInput, FormFields as AdaptiveFields } from './forms';
import {useBusinessPreset} from './BusinessVocabulary';
import {assetLabels,assetLabel} from '../domain/repair-sectors';
import { OptionalNote } from './OptionalNote';
import { ReceptionServices, type ReceptionCatalog } from './ReceptionServices';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput as NativeInput, View } from 'react-native';
import { shape, spacing } from '../theme';
import { StackActions, useFocusEffect, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { List, Portal,  Text, useTheme } from 'react-native-paper';
import { LoadingIndicator } from './LoadingFeedback';
import { SearchInput } from './SearchInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Draft, type FormFields, emptyFields, requestFromDraft } from '../domain/draft';
import { DraftStore, ReceptionDraftSession } from '../domain/draft';
import { ActionButton as Button, DataState } from './components';
import { DomainError, type DemoSession, type ReceptionRepository } from '../domain/types';
import { useDemo, type Routes } from './DemoContext';
import { errorMessage, shortId, styles } from './shared';
import { changeReceptionField, defaultCustomerVehicle } from '../domain/customer-vehicle-selection';
import {receptionConflictText} from '../domain/reception-conflict';
import {rememberReceptionCopy,readReceptionCopy,forgetReceptionCopy} from '../domain/reception-volatile-copy';
import {longTextWrap} from './text-wrap';

export function ReceiveScreen({ navigation }: NativeStackScreenProps<Routes, 'Receive'>) {
  const runtime = useDemo();
  return <ReceptionForm navigation={navigation} {...runtime} />;
}
export type ReceptionRuntime = {
  repository: Pick<ReceptionRepository, 'customers' | 'vehicles' | 'receive'>;
  drafts: DraftStore; session: DemoSession; uuid: () => string;
};
export type LookupState = { loading: boolean; error: string; retry: () => void; truncated?: boolean; customerId?: string };
export function ReceptionForm({ navigation, repository, drafts, session, uuid, lookup, services }: ReceptionRuntime & {
  navigation: Pick<NativeStackScreenProps<Routes, 'Receive'>['navigation'], 'dispatch' | 'goBack'>;
  services?: ReceptionCatalog;
  lookup?: { customers: LookupState; vehicles: LookupState; customerSearch: (text: string) => void; customerSelection: (id: string) => void };
}) {
  const headingId=useId(),copyWarningId=useId(),loadErrorId=useId();
  const preset=useBusinessPreset();
  const editorDrafts=useMemo(()=>new ReceptionDraftSession(drafts),[drafts]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const latest = useRef<Draft | null>(null);
  const completed = useRef(false);
  const autoForCustomer = useRef<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const saving = useRef(false);
  const conflicted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [assetOpen, setAssetOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loadingDraft,setLoadingDraft]=useState(true),restoreFocus=useRef(new RetryFocus()).current;
  const [conflictCopy,setConflictCopy]=useState<FormFields|null>(null);
  const conflictCopyRef=useRef(conflictCopy);conflictCopyRef.current=conflictCopy;
  useUnsavedCopyUnloadGuard(!!conflictCopy);
  useEffect(()=>{setConflictCopy(null);},[session.actor_id,session.business_id]);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<'discard' | 'saving' | 'storage' | null>(null);
  const [copyExitAction,setCopyExitAction]=useState<NavigationAction|null>(null);
  const scroll = useRef<ScrollView>(null);
  const copyWarningOrigin=useRef<Element|null>(null),[copyWarningAttempt,setCopyWarningAttempt]=useState(0);
  const copyWarningRouteActive=useRef(false);
  useFocusEffect(useCallback(()=>{copyWarningRouteActive.current=true;return()=>{copyWarningRouteActive.current=false;restoreFocus.cancel();};},[restoreFocus]));
  useEffect(()=>()=>restoreFocus.cancel(),[editorDrafts,session.actor_id,session.business_id,restoreFocus]);
  useEffect(()=>{if(!copyWarningRouteActive.current){restoreFocus.cancel();return;}const result=restoreFocus.settle(loadingDraft,loadError);if(result&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(result.failed?loadErrorId:headingId),result.origin,document);},[loadingDraft,loadError,restoreFocus,loadErrorId,headingId]);
  const retryDraft=()=>{if(!copyWarningRouteActive.current||!loadError||loadingDraft)return;if(Platform.OS==='web')restoreFocus.arm(document.activeElement,loadError);setAttempt(a=>a+1);};
  const warnCopyAction=(message:string)=>{if(Platform.OS==='web')copyWarningOrigin.current=document.activeElement;setError(message);setCopyWarningAttempt(n=>n+1);};
  useEffect(()=>{if(!copyWarningAttempt)return;const frame=requestAnimationFrame(()=>{if(!copyWarningRouteActive.current)return;if(Platform.OS==='web'){if(focusAttentionFeedback(document.getElementById(copyWarningId),copyWarningOrigin.current,document))scroll.current?.scrollTo({y:0,animated:false});}else scroll.current?.scrollTo({y:0,animated:false});});return()=>cancelAnimationFrame(frame);},[copyWarningAttempt,copyWarningId]);
  const nameInput = useRef<NativeInput>(null);
  const descriptionInput = useRef<NativeInput>(null);
  const reasonInput = useRef<NativeInput>(null);
  const theme = useTheme();
  useEffect(() => { lookup?.customerSearch(customerSearch); }, [customerSearch, lookup?.customerSearch]);

  useEffect(() => {
    let active = true;
    setLoadingDraft(true);
    setLoadError('');
    void editorDrafts.initialize(session).then(stored => {
      if (!active) return;
      const held=readReceptionCopy(drafts,session);
      if(held){if(stored&&JSON.stringify(held)===JSON.stringify(stored.fields))forgetReceptionCopy(drafts,session,held);else setConflictCopy(existing=>existing??held);}
      const value = stored ?? { schema_version: 1 as const, actor_id: session.actor_id!,
        business_id: session.business_id, operation_key: uuid(), fields: {...emptyFields(),assetKind:preset.assetKind,serialNumber:''}, pending_request: null };
      conflicted.current = false;latest.current = value;
      setDraft(value);setError('');setLoadingDraft(false);
      setDraftStatus(stored ? 'Captura local recuperada.' : 'Nueva captura.');
    }).catch(e => { if (active) {const held=readReceptionCopy(drafts,session);if(held)setConflictCopy(existing=>existing??held);setLoadError(errorMessage(e));setLoadingDraft(false);} });
    return () => { active = false; };
  }, [editorDrafts, session, uuid, attempt]);

  const persist = async (value: Draft) => {
    try { await editorDrafts.write(session, value); forgetReceptionCopy(drafts,session,value.fields);if (mounted.current && latest.current === value) {setDraftStatus(draftSavedCopy(Platform.OS));setError(previous=>previous===errorMessage(new DomainError('STORAGE_ERROR'))?'':previous);} }
    catch (e) { if(e instanceof DomainError&&e.code==='DRAFT_CONFLICT'){conflicted.current=true;if(mounted.current){const fields=(latest.current??value).fields;setConflictCopy(existing=>existing??fields);setLoadError('La captura cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}}if (mounted.current && latest.current === value) setDraftStatus('Captura aún no confirmada en almacenamiento local.'); throw e; }
  };
  useEffect(() => {
    if (!draft || completed.current || busy || loadError || conflicted.current || conflictCopy) return;
    const timeout = setTimeout(() => {
      if (completed.current || saving.current) return;
      void persist(draft).catch(e => { if (mounted.current && latest.current === draft) setError(errorMessage(e)); });
    }, 400);
    return () => clearTimeout(timeout);
    // Persist only a changed capture, not status/error state.
  }, [draft, busy, loadError, conflictCopy]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' && latest.current && !completed.current && !saving.current && !conflicted.current && !conflictCopyRef.current) {
        const value=latest.current;void editorDrafts.write(session,value).then(()=>forgetReceptionCopy(drafts,session,value.fields)).catch(() => undefined);
      }
    });
    return () => {
      subscription.remove();
      if (latest.current && !completed.current && !saving.current && !conflicted.current && !conflictCopyRef.current){const value=latest.current;void editorDrafts.write(session,value).then(()=>forgetReceptionCopy(drafts,session,value.fields)).catch(() => undefined);}
    };
  }, [editorDrafts, session]);

  usePreventRemove(Boolean(conflictCopy || draft && !completed.current), ({ data }) => {
    if (conflictCopy) { setCopyExitAction(data.action); return; }
    if (completed.current) { navigation.dispatch(data.action); return; }
    if (saving.current) { setDialog('saving'); return; }
    if (!latest.current) return;
    saving.current = true; setBusy(true);
    void persist(latest.current).then(() => { if (mounted.current) navigation.dispatch(data.action); })
      .catch(e => { if (mounted.current) { setError(errorMessage(e)); setDialog('storage'); } })
      .finally(() => { saving.current = false; if (mounted.current) setBusy(false); });
  });
  useEffect(() => {
    if (busy || !invalidField) return;
    const frame = requestAnimationFrame(() => {
      if (invalidField === 'customer.name') nameInput.current?.focus();
      else if (invalidField === 'vehicle.description') descriptionInput.current?.focus();
      else if (invalidField === 'intake_reason') reasonInput.current?.focus();
      else scroll.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [invalidField, busy]);

  const effectiveCustomerId = draft?.fields.customerMode === 'existing' ? draft.fields.customerId : '';
  useEffect(() => { lookup?.customerSelection(effectiveCustomerId); }, [effectiveCustomerId, lookup?.customerSelection]);
  useEffect(() => {
    if (!draft || !autoForCustomer.current || completed.current || busy || conflictCopy || draft.pending_request ||
      (lookup && (lookup.vehicles.loading || lookup.vehicles.error || lookup.vehicles.customerId !== effectiveCustomerId))) return;
    const options = repository.vehicles(session, '', effectiveCustomerId);
    const fields = defaultCustomerVehicle(draft.fields, options, autoForCustomer.current, false);
    if (fields === draft.fields) return;
    const next = { ...draft, fields };
    autoForCustomer.current = null;
    rememberReceptionCopy(drafts,session,next);latest.current = next; setDraft(next);
  }, [draft, repository, session, effectiveCustomerId, lookup?.vehicles.loading, lookup?.vehicles.error, lookup?.vehicles.customerId, busy, conflictCopy]);

  const unsavedCopy=conflictCopy?<View style={styles.gap}><Text variant="titleMedium">Tu captura sin guardar</Text>
    <Text>Esta copia no se aplicó al formulario ni se guardó. Permanece solo en la memoria de la app y puede perderse al cerrarla. Puedes seleccionar y copiar los datos. Para seguir editando, descarta la copia cuando ya no la necesites.</Text>
    <Text selectable style={longTextWrap}>{receptionConflictText(conflictCopy)}</Text></View>:null;
  const discardCopy=()=>{if(conflictCopy)forgetReceptionCopy(drafts,session,conflictCopy);const next=readReceptionCopy(drafts,session);setConflictCopy(next);if(!next)setError(previous=>previous==='Antes de guardar, copia los datos que necesites y descarta la copia sin guardar.'||previous==='Antes de descartar la captura, copia los datos que necesites y descarta la copia sin guardar.'?'':previous);};
  const copyExitDialog=<Portal><Dialog visible={copyExitAction!==null} focusReturnId={headingId} dismissable={!busy} onDismiss={()=>{if(!busy)setCopyExitAction(null);}}>
    <Dialog.Title>Salir sin guardar la copia</Dialog.Title>
    <Dialog.Content><Text>La copia solo permanece en esta pantalla y se perderá al salir. Puedes quedarte para copiar sus datos.</Text></Dialog.Content>
    <Dialog.Actions><Button disabled={busy} onPress={()=>setCopyExitAction(null)}>Conservar copia</Button><Button disabled={busy} onPress={()=>{
      const action=copyExitAction;if(!action||saving.current)return;
      if(completed.current||loadError||conflicted.current||!latest.current){if(conflictCopy)forgetReceptionCopy(drafts,session,conflictCopy);setCopyExitAction(null);navigation.dispatch(action);return;}
      saving.current=true;setBusy(true);void persist(latest.current).then(()=>{if(mounted.current){if(conflictCopy)forgetReceptionCopy(drafts,session,conflictCopy);setCopyExitAction(null);navigation.dispatch(action);}}).catch(e=>{if(mounted.current){setCopyExitAction(null);setError(errorMessage(e));setDialog('storage');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
    }}>Salir y perder copia</Button></Dialog.Actions>
  </Dialog></Portal>;
  if (loadError) return <SafeAreaView style={{ flex: 1, padding: 24 }} edges={['bottom']}>
    <ScrollView contentContainerStyle={styles.gap}><Text variant="titleLarge" accessibilityRole="header" nativeID={headingId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>Recibir {assetLabels[preset.assetKind].toLowerCase()}</Text><Text accessibilityRole="alert" accessibilityLabel={loadError} nativeID={loadErrorId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>{loadError}</Text>{unsavedCopy}{unsavedCopy?<DiscardUnsavedCopyButton onDiscard={discardCopy} focusReturnId={headingId}/>:null}<Button onPress={retryDraft}>Reintentar lectura de captura</Button></ScrollView>{copyExitDialog}
  </SafeAreaView>;
  if (!draft||loadingDraft) return <><LoadingIndicator style={{ flex: 1 }} label="Recuperando captura local" />{copyExitDialog}</>;

  const locked = busy || Boolean(draft.pending_request) || Boolean(conflictCopy);
  const itemLabel=assetLabels[draft.fields.assetKind??'vehicle'];
  const update = <K extends keyof FormFields>(key: K, value: FormFields[K]) => {
    if (locked || saving.current) return;
    const fields = changeReceptionField(latest.current?.fields??draft.fields, key, value);
    if (fields === draft.fields) return;
    if (key === 'customerId' || key === 'customerMode') {
      autoForCustomer.current = fields.customerMode === 'existing' && fields.customerId ? fields.customerId : null;
    } else if (key === 'vehicleMode') {
      autoForCustomer.current = value === 'existing' ? effectiveCustomerId || null : null;
    } else if (key === 'vehicleId') autoForCustomer.current = null;
    const next = { ...draft, fields };
    rememberReceptionCopy(drafts,session,next);latest.current = next; setDraft(next); setError(''); setInvalidField('');
    setDraftStatus('Conservando captura local…');
  };
  const fieldError = (field: string, message: string) => invalidField === field ?
    <HelperText type="error" visible accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</HelperText> : null;
  const fieldMessage = (field: string, message: string) => invalidField === field ? message : undefined;
  const save = async () => {
    if (saving.current) return;
    if (conflictCopy) { warnCopyAction('Antes de guardar, copia los datos que necesites y descarta la copia sin guardar.'); return; }
    saving.current = true; setBusy(true); setError(''); setInvalidField('');let prepared=false;
    try {
      const request = draft.pending_request ?? requestFromDraft(draft);
      const pending: Draft = { ...draft, pending_request: request };
      latest.current = pending; setDraft(pending);
      // Intent must be durable before any effect can be created.
      await persist(pending);prepared=true;
      const result = await repository.receive(session, request);
      // A prior identity/context must not clear a capture or navigate a replacement screen.
      if (!mounted.current) return;
      try { if(!await editorDrafts.clear(session,pending)){conflicted.current=true;setLoadError('El trabajo se guardó, pero la captura local cambió. Vuelve a consultar.');return;} }
      catch {
        // Keep the frozen intent; a later retry recovers the already stored job.
        setError('El trabajo se guardó, pero no se pudo retirar la captura. Reintenta para recuperar el mismo trabajo.');
        return;
      }
      if (!mounted.current) return;
      completed.current = true;
      navigation.dispatch(StackActions.replace('Detail', { jobId: result.data.job_id }));
    } catch (e) {
      if (!mounted.current) return;
      if(e instanceof DomainError&&e.code==='DRAFT_CONFLICT')return;
      const uncertain = e instanceof DomainError && e.code === 'VALIDATION_ERROR' && !!draft.pending_request;
      const field = !uncertain && e instanceof DomainError && e.code === 'VALIDATION_ERROR' ? e.field ?? '' : '';
      const serviceIndex = /^requested_services\.(\d+)(?:\.|$)/.exec(field)?.[1];
      const displayed = ['customer.id','customer.name','customer.phone','customer.address','customer.internal_note','vehicle.id','vehicle.description','vehicle.brand','vehicle.model','vehicle.plate','vehicle.serial_number','intake_reason','internal_note','requested_services'].includes(field) || (serviceIndex!==undefined && Number(serviceIndex)<(draft.fields.requestedServices?.length??0));
      if (uncertain) setError('No se pudo confirmar el intento anterior. Conserva la captura y contacta a soporte antes de crear otro trabajo.');
      else setError(displayed ? '' : errorMessage(e));
      if (!uncertain && e instanceof DomainError && e.code === 'VALIDATION_ERROR') {
        setInvalidField(e.field ?? '');
        if (['customer.phone','customer.address','customer.internal_note'].includes(field)) setContactOpen(true);
        if (['vehicle.brand','vehicle.model','vehicle.plate','vehicle.serial_number'].includes(field)) setAssetOpen(true);
      }
      if (!uncertain && e instanceof DomainError && (e.code === 'VALIDATION_ERROR' || e.code === 'REFERENCE_UNAVAILABLE')) {
        // Definite rejection has no effect; permit correction without changing intention.
        if(prepared){const frozen=latest.current!;try{const editable=await editorDrafts.releasePending(session,frozen.operation_key);if(!mounted.current||latest.current!==frozen)return;if(!editable){conflicted.current=true;setLoadError('La captura cambió. Vuelve a consultar antes de continuar.');return;}latest.current=editable;setDraft(editable);}catch{conflicted.current=true;setLoadError('No se pudo confirmar la captura local. Vuelve a consultar.');return;}}
      }
    } finally { saving.current = false; if (mounted.current) setBusy(false); }
  };
  const selectedCustomer = repository.customers(session).find(c => c.id === draft.fields.customerId);
  const vehicleChoicesReady = !lookup || (lookup.vehicles.customerId === effectiveCustomerId && !lookup.vehicles.loading && !lookup.vehicles.error);
  const selectedVehicle = repository.vehicles(session, '', effectiveCustomerId).find(v => v.id === draft.fields.vehicleId);
  const discard = async () => {
    if (saving.current || latest.current?.pending_request) return;
    if (conflictCopy) { setDialog(null); warnCopyAction('Antes de descartar la captura, copia los datos que necesites y descarta la copia sin guardar.'); return; }
    // Block the debounce/background writer before clearing; its queue drains first.
    saving.current = true; setBusy(true);
    try {
      const expected=latest.current;if(!expected||!await editorDrafts.clear(session,expected)){conflicted.current=true;setDialog(null);setLoadError('La captura cambió. No se descartó; vuelve a consultar.');return;}
      forgetReceptionCopy(drafts,session,expected.fields);completed.current = true; setDialog(null); navigation.goBack();
    } catch (e) { setError(errorMessage(e)); setDialog(null); }
    finally { saving.current = false; setBusy(false); }
  };

  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
    {copyExitDialog}
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={90}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <WorkMasthead label="NUEVO TRABAJO"><Text variant="headlineSmall" accessibilityRole="header" nativeID={headingId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}>Recibir {itemLabel.toLowerCase()}</Text>
        <Text variant="bodySmall">Cliente, lo recibido y motivo. Los demás datos pueden esperar.</Text></WorkMasthead>
        <Text variant="bodySmall" accessibilityLiveRegion="polite">{draft.pending_request?'':draftStatus}</Text>
        <View nativeID={copyWarningId} accessibilityLabel={error||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={error}/></View>
        {unsavedCopy?<View style={styles.gap}>{unsavedCopy}<DiscardUnsavedCopyButton onDiscard={discardCopy} focusReturnId={headingId}/></View>:null}
        {draft.pending_request ? <><Text>Hay una intención pendiente. Los datos están bloqueados para reintentar sin duplicar el trabajo.</Text><PendingTabWarning/></> : null}
        <WorkSurface style={styles.gap}>
        <FormStep number={1} title="Cliente" />
        <View style={[styles.row, receptionVisual.segment, { borderColor: theme.colors.outlineVariant }]}>
          <Button mode={draft.fields.customerMode === 'existing' ? 'contained' : 'text'} style={receptionVisual.segmentButton} contentStyle={styles.button}
            accessibilityLabel={draft.fields.customerMode === 'existing' ? 'Cliente guardado, seleccionado' : 'Seleccionar cliente guardado'} disabled={locked} onPress={() => update('customerMode', 'existing')}>Guardado</Button>
          <Button mode={draft.fields.customerMode === 'new' ? 'contained' : 'text'} style={receptionVisual.segmentButton} contentStyle={styles.button}
            accessibilityLabel={draft.fields.customerMode === 'new' ? 'Cliente nuevo, seleccionado' : 'Seleccionar cliente nuevo'} disabled={locked} onPress={() => update('customerMode', 'new')}>Nuevo</Button>
        </View>
        {draft.fields.customerMode === 'existing' ? <>
          <SearchInput value={customerSearch} onChangeText={setCustomerSearch} placeholder="Nombre o teléfono"
            accessibilityLabel="Buscar cliente guardado" editable={!locked} />
          <Text variant="bodyLarge">{selectedCustomer ? 'Seleccionado: ' + selectedCustomer.name + ' · Ficha ' + shortId(selectedCustomer.id) : draft.fields.customerId ? 'Ficha seleccionada: ' + shortId(draft.fields.customerId) + ' (no disponible en esta lista)' : 'Selecciona una ficha'}</Text>
          {fieldError('customer.id', 'Selecciona un cliente guardado.')}
          {lookup ? <DataState loading={lookup.customers.loading} error={lookup.customers.error} onRetry={lookup.customers.retry} /> : null}
          {lookup?.customers.truncated ? <Text variant="bodySmall">Primeras 50 coincidencias. Escribe más datos para precisar la búsqueda.</Text> : null}
          <View role="radiogroup" accessibilityLabel="Cliente guardado">{(!lookup || (!lookup.customers.loading && !lookup.customers.error)) && repository.customers(session, customerSearch).map(c => <View key={c.id}>
            <RadioItem label={c.name + ' · Ficha ' + shortId(c.id)} value={c.id} disabled={locked}
              status={draft.fields.customerId === c.id ? 'checked' : 'unchecked'} onPress={() => update('customerId', c.id)} />
            <Text variant="bodySmall">{c.phone || 'Sin teléfono'}{c.internal_note ? ' · ' + c.internal_note : ''}</Text>
          </View>)}</View>
          {!lookup?.customers.loading && !lookup?.customers.error && !repository.customers(session, customerSearch).length ? <Text variant="bodySmall">Sin coincidencias. Cambia la búsqueda o selecciona Nuevo.</Text> : null}
        </> : <>
          <FieldInput inputRef={nameInput} label="Nombre del cliente *" accessibilityLabel="Nombre del cliente" value={draft.fields.name}
            returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => (descriptionInput.current ?? reasonInput.current)?.focus()}
            disabled={locked} onChangeText={v => update('name', v)} autoComplete="name" maxLength={200}
            message={fieldMessage('customer.name','Escribe el nombre del cliente (hasta 200 caracteres).')} />
          <Accordion title="Teléfono, domicilio y nota (opcionales)" titleNumberOfLines={0} expanded={contactOpen} onPress={()=>setContactOpen(v=>!v)} left={p => <List.Icon {...p} icon="account-details-outline" />}>
            <View style={styles.gap}><AdaptiveFields><FieldInput label="Teléfono" accessibilityLabel="Teléfono" keyboardType="phone-pad" autoComplete="tel" value={draft.fields.phone}
              disabled={locked} onChangeText={v => update('phone', v)} maxLength={40} message={fieldMessage('customer.phone','Revisa el teléfono (hasta 40 caracteres).')} />
            <FieldInput label="Domicilio" accessibilityLabel="Domicilio" autoComplete="street-address" value={draft.fields.address}
              disabled={locked} onChangeText={v => update('address', v)} maxLength={500} multiline message={fieldMessage('customer.address','Revisa el domicilio (hasta 500 caracteres).')} /></AdaptiveFields>
            <FieldInput label="Nota interna del cliente" accessibilityLabel="Nota interna del cliente" value={draft.fields.customerNote}
              disabled={locked} onChangeText={v => update('customerNote', v)} maxLength={4000} multiline message={fieldMessage('customer.internal_note','Revisa la nota del cliente (hasta 4000 caracteres).')} /></View>
          </Accordion>
        </>}
        </WorkSurface>
        <WorkSurface style={styles.gap}>
        <FormStep number={2} title="Equipo o vehículo" />
        <View style={[styles.row, receptionVisual.segment, { borderColor: theme.colors.outlineVariant }]}>
          <Button mode={draft.fields.vehicleMode === 'existing' ? 'contained' : 'text'} style={receptionVisual.segmentButton} contentStyle={styles.button}
            accessibilityLabel={draft.fields.vehicleMode === 'existing' ? 'Equipo o vehículo guardado, seleccionado' : 'Seleccionar equipo o vehículo guardado'} disabled={locked || !effectiveCustomerId} onPress={() => update('vehicleMode', 'existing')}>Guardado</Button>
          <Button mode={draft.fields.vehicleMode === 'new' ? 'contained' : 'text'} style={receptionVisual.segmentButton} contentStyle={styles.button}
            accessibilityLabel={draft.fields.vehicleMode === 'new' ? 'Equipo o vehículo nuevo, seleccionado' : 'Seleccionar equipo o vehículo nuevo'} disabled={locked} onPress={() => update('vehicleMode', 'new')}>Nuevo</Button>
        </View>
        {draft.fields.vehicleMode === 'existing' ? <>
          <Text variant="bodyLarge">{selectedVehicle ? 'Seleccionado: ' + selectedVehicle.description : draft.fields.vehicleId ? 'Ficha seleccionada: ' + shortId(draft.fields.vehicleId) + ' (no disponible en esta lista)' : 'Selecciona una ficha de este cliente.'}</Text>
          {fieldError('vehicle.id', 'Selecciona una ficha guardada.')}
          {lookup ? <DataState loading={lookup.vehicles.loading || lookup.vehicles.customerId !== effectiveCustomerId} error={lookup.vehicles.error} onRetry={lookup.vehicles.retry} /> : null}
          {vehicleChoicesReady && lookup?.vehicles.truncated ? <Text variant="bodySmall">Se muestran las primeras 50 fichas de este cliente.</Text> : null}
          <View role="radiogroup" accessibilityLabel="Equipos o vehículos del cliente">{vehicleChoicesReady && repository.vehicles(session, '', effectiveCustomerId).map(v => <RadioItem key={v.id}
            label={assetLabel(v)+': '+v.description + (v.plate ? ' · ' + v.plate : '') + (v.serial_number?' · '+v.serial_number:'')} value={v.id} disabled={locked}
            status={draft.fields.vehicleId === v.id ? 'checked' : 'unchecked'} onPress={() => update('vehicleId', v.id)} />)}</View>
          {vehicleChoicesReady && !repository.vehicles(session, '', effectiveCustomerId).length ? <Text variant="bodySmall">Este cliente aún no tiene equipos o vehículos guardados. Selecciona Nuevo.</Text> : null}
        </> : <>
          <FieldInput inputRef={descriptionInput} label={itemLabel+" recibido *"}
            accessibilityLabel={"Descripción reconocible del "+itemLabel.toLowerCase()}
            returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => reasonInput.current?.focus()}
            value={draft.fields.description} disabled={locked} onChangeText={v => update('description', v)}
            message={fieldMessage('vehicle.description','Describe lo recibido (hasta 200 caracteres).')} maxLength={200}
            helper="Identifica lo recibido con una descripción breve. No requiere foto, placa ni serie." />
          <Accordion title={"Tipo: "+itemLabel} titleNumberOfLines={0}><View role="radiogroup" accessibilityLabel="Tipo de equipo o vehículo">{(Object.keys(assetLabels) as (keyof typeof assetLabels)[]).map(kind=><RadioItem key={kind} label={assetLabels[kind]} value={kind} status={(draft.fields.assetKind??'vehicle')===kind?'checked':'unchecked'} disabled={locked} onPress={()=>{update('assetKind',kind);if(kind!=='vehicle')update('plate','');}}/>)}</View></Accordion>
          <Accordion title="Marca, modelo e identificación (opcionales)" titleNumberOfLines={0} expanded={assetOpen} onPress={()=>setAssetOpen(v=>!v)} left={p => <List.Icon {...p} icon="car-info" />}>
            <View style={styles.gap}><AdaptiveFields><FieldInput label="Marca" accessibilityLabel="Marca" value={draft.fields.brand} disabled={locked} onChangeText={v => update('brand', v)} maxLength={100} message={fieldMessage('vehicle.brand','La marca admite hasta 100 caracteres.')} />
            <FieldInput label="Modelo" accessibilityLabel="Modelo" value={draft.fields.model} disabled={locked} onChangeText={v => update('model', v)} maxLength={100} message={fieldMessage('vehicle.model','El modelo admite hasta 100 caracteres.')} /></AdaptiveFields>
            {(draft.fields.assetKind??'vehicle')==='vehicle'?<FieldInput label="Placa" accessibilityLabel="Placa" value={draft.fields.plate} disabled={locked} onChangeText={v => update('plate', v)} maxLength={30} autoCapitalize="characters" message={fieldMessage('vehicle.plate','La placa admite hasta 30 caracteres.')} />:null}{draft.fields.assetKind?<FieldInput label="Serie / identificador" accessibilityLabel="Número de serie / identificador" value={draft.fields.serialNumber??''} disabled={locked} onChangeText={v=>update('serialNumber',v)} maxLength={100} message={fieldMessage('vehicle.serial_number','La serie admite hasta 100 caracteres.')} />:null}</View>
          </Accordion>
        </>}
        </WorkSurface>
        <WorkSurface style={styles.gap}>
        <FormStep number={3} title="Recepción" />
        <FieldInput inputRef={reasonInput} label="Motivo de ingreso *" multiline
          accessibilityLabel="Motivo de ingreso / problema reportado"
          value={draft.fields.intakeReason} disabled={locked} onChangeText={v => update('intakeReason', v)}
          message={fieldMessage('intake_reason','Escribe el motivo del trabajo (hasta 2000 caracteres).')} maxLength={2000} />
        <OptionalNote value={draft.fields.jobNote} onChange={v => update('jobNote', v)} disabled={locked}
          label="Nota interna del trabajo" maxLength={4000} error={invalidField === 'internal_note'} errorMessage={fieldMessage('internal_note','Revisa la nota del trabajo (hasta 4000 caracteres).')} />
        <ReceptionServices values={draft.fields.requestedServices ?? []} onChange={v => update('requestedServices', v)} uuid={uuid} disabled={locked} catalog={services} errorField={invalidField} />
        </WorkSurface>
        <WorkFormActions>
          <Button mode="contained" icon="content-save-outline" onPress={() => void save()} loading={busy} disabled={busy} contentStyle={styles.button}>
            {draft.pending_request ? 'Reintentar la misma recepción' : 'Guardar trabajo'}
          </Button>
          <View style={styles.row}><Button disabled={busy} contentStyle={styles.button} onPress={() => navigation.goBack()}>Volver y conservar captura</Button>
          {!draft.pending_request ? <Button disabled={busy} contentStyle={styles.button}
            onPress={() => conflictCopy ? warnCopyAction('Antes de descartar la captura, copia los datos que necesites y descarta la copia sin guardar.') : setDialog('discard')}>Descartar captura</Button> : null}</View>
        </WorkFormActions>
      </ScrollView>
    </KeyboardAvoidingView>
    <Portal>
      {dialog ? <Dialog visible dismissable={!busy} onDismiss={() => setDialog(null)}>
        <Dialog.Title>{dialog === 'discard' ? 'Descartar captura' : dialog === 'saving' ? 'Guardando' : 'Captura no conservada'}</Dialog.Title>
        <Dialog.Content><Text>{dialog === 'discard' ? 'No se ha recibido este trabajo. ¿Quieres borrar solo este borrador?' :
          dialog === 'saving' ? 'Espera a que se confirme la recepción. Tu captura se conserva para reintentar.' : 'No salimos para evitar perder tus datos. Reintenta el guardado local.'}</Text></Dialog.Content>
        <Dialog.Actions>
          <Button disabled={busy} onPress={() => setDialog(null)}>{dialog === 'discard' ? 'Conservar captura' : 'Entendido'}</Button>
          {dialog === 'discard' ? <Button disabled={busy} loading={busy} textColor={theme.colors.error} onPress={() => void discard()}>Descartar captura</Button> : null}
        </Dialog.Actions>
      </Dialog> : null}
    </Portal>
  </SafeAreaView>;
}
// Guardado/Nuevo as one segmented control; each step is its own card.
const receptionVisual = StyleSheet.create({
  segment: { borderWidth: 1, borderRadius: shape.control + 4, padding: spacing.xs, gap: spacing.xs, flexWrap: 'nowrap' },
  segmentButton: { flexGrow: 1, flexBasis: 0 },
});
