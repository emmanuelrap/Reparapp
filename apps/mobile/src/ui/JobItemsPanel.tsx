import { WorkFormActions } from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {itemEditConflictText} from './ItemEditConflictCopy';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {longTextWrap} from './text-wrap';
import {draftSavedCopy,itemRecoveryWarning} from './draft-storage-copy';
import { Accordion } from './Accordion';
import {RadioItem} from './RadioItem';
import { CheckItem } from './CheckItem';
import { Dialog } from './AppDialog';
import {SupplyPicker} from './SupplyPicker';
import {WarrantyPanel} from './WarrantyPanel';
import type {SupplyCatalog} from '../data/supply-catalog';
import {applySupplyTemplate} from '../domain/supply-catalog';
import { OptionalNote } from './OptionalNote';
import { ServiceEditor } from './ServiceEditor';
import { MaterialEditor } from './MaterialEditor';
import { ItemInput } from './ItemInput';
import { MaterialOptions } from './MaterialOptions';
import {materialStatusLabels} from './material-status-labels';
import type { MaterialEditDraftStore } from '../data/material-edit-drafts';
import type { ServiceEditDraftStore } from '../data/service-edit-drafts';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, View } from 'react-native';
import {  List, Portal,  Text } from 'react-native-paper';
import { randomUUID } from 'expo-crypto';
import type { WorkshopReader } from '../data/workshop-read';
import { JobItemDraftStore, type ItemDraft, type ItemScope } from '../data/job-item-drafts';
import { DraftEditSession } from '../data/draft-edit-session';
import type { SupabaseJobItems } from '../data/supabase-job-items';
import { ItemError, applyServiceTemplate, emptyItem, itemErrorMessage, itemRequest, itemTotals, lineTotal, money, type ItemFields, type JobItem } from '../domain/job-items';
import { itemFieldFeedback, serviceFeedbackFields } from './field-feedback';
import { FieldFeedback as HelperText, FormFields, RecordRow } from './forms';
import { ActionButton, DataState } from './components';
import { Section, styles } from './shared';
import { useRemoteResource, useRefreshOnFocus } from './useRemoteResource';
import {focusAttentionFeedback} from './attention-feedback';
type TextFieldKey = Exclude<keyof ItemFields, 'kind' | 'saveTemplate' | 'suppliedBy' | 'materialStatus'>;
export type WarrantyItemsSnapshot = { jobId: string; jobVersion?: number; items: JobItem[] };

function ItemSummary({ item, deliveredOn }: { item: JobItem; deliveredOn?: string | null }) {
  const total = lineTotal(item);
  return <RecordRow title={item.name}>
    {item.kind === 'material' ? <Text variant="bodySmall">{item.quantity_milli / 1000} {item.unit}</Text> : null}
    <Text variant="labelSmall">Importe</Text>
    <Text variant="titleMedium">{total === null ? 'Pendiente' : money(total)}</Text>
    {item.kind === 'material' ? <Text variant="bodySmall">{materialStatusLabels[item.material_status!]} · Lo proporciona: {item.supplied_by === 'customer' ? 'Cliente' : 'Negocio'}</Text> : null}
    <Accordion title={item.note ? 'Más información · Con nota' : 'Más información'} titleNumberOfLines={0} accessibilityLabel={`Más información de ${item.name}`}>
      <View style={styles.gap}>
      {item.description ? <Text variant="bodyLarge">{item.description}</Text> : null}
      {item.kind === 'material' ? <>
        <Text variant="bodySmall">Precio unitario: {item.unit_price_cents === null ? 'Pendiente' : money(item.unit_price_cents)}</Text>
        <Text variant="bodySmall">Costo unitario interno: {item.purchase_cost_cents === null ? 'Pendiente' : money(item.purchase_cost_cents)}</Text>
        <Text variant="bodySmall">Tienda: {item.store_name ?? 'Pendiente'} · Compra: {item.purchased_on ?? 'Pendiente'}</Text>
      </> : null}
      <Text>Garantía: {item.warranty_months === null ? 'Duración pendiente' : item.warranty_months + ' meses'} · {item.kind === 'service' ? deliveredOn ? 'Inicio: ' + deliveredOn : 'Inicio: consultar entrega efectiva' : item.purchased_on ? 'Inicio: ' + item.purchased_on : 'Inicio pendiente de fecha de compra'}</Text>
      {item.warranty_coverage ? <Text>Cobertura: {item.warranty_coverage}</Text> : null}
      {item.warranty_exclusions ? <Text>Exclusiones: {item.warranty_exclusions}</Text> : null}
      {item.note ? <Text variant="bodyLarge">Nota: {item.note}</Text> : null}
      </View>
    </Accordion>
  </RecordRow>;
}
export function JobItemsPanel({ supplyService, reader, writer, drafts:store, serviceDrafts, materialDrafts, scope, owner, closed, deliveredOn, deliveryReady=false, timezone, cancelled=false, jobVersion, onSaved, onWarrantyItems }: {
  onWarrantyItems?: (snapshot: WarrantyItemsSnapshot | null) => void;
  jobVersion?:number;timezone?:string;deliveryReady?:boolean;cancelled?:boolean;deliveredOn?: string | null; materialDrafts: MaterialEditDraftStore; serviceDrafts: ServiceEditDraftStore; supplyService?:SupplyCatalog; reader: WorkshopReader; writer: SupabaseJobItems; drafts: JobItemDraftStore; scope: ItemScope; owner: boolean; closed: boolean; onSaved: () => void;
}) {
  const drafts=useMemo(()=>new DraftEditSession(store),[store]);
  const load = useCallback(async (signal: AbortSignal) => {
    const [items, templates] = await Promise.all([reader.jobItems(scope.actorId, scope.businessId, scope.jobId, signal), reader.serviceTemplates(scope.actorId, scope.businessId, signal)]);
    return { items, templates, jobId: scope.jobId, jobVersion };
  }, [reader, scope.actorId, scope.businessId, scope.jobId, jobVersion]);
  const resource = useRemoteResource(load, false);
  const editorScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
  const [loadedEditorScope,setLoadedEditorScope]=useState('');
  useEffect(()=>{if(resource.data)setLoadedEditorScope(editorScope);},[resource.data,editorScope]);
  useEffect(() => { onWarrantyItems?.(resource.loading || resource.error ? null : resource.data ?? null); }, [onWarrantyItems, resource.data, resource.loading, resource.error]);
  useRefreshOnFocus(resource.retry);
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const current = useRef<ItemDraft | null>(null), saving = useRef(false), mounted = useRef(true), refreshAfterRecovery = useRef(false);
  const [unconfirmedDraft,setUnconfirmedDraft]=useState<ItemDraft|null>(null);
  const detachedCopy=!!unconfirmedDraft&&current.current!==unconfirmedDraft&&!saving.current;
  const protectedText=unconfirmedDraft?`${unconfirmedDraft.fields.kind==='service'?'Servicio':'Insumo'}\n${itemEditConflictText(unconfirmedDraft.fields,unconfirmedDraft.fields.kind)}${unconfirmedDraft.fields.kind==='service'?`\nGuardar también en catálogo: ${unconfirmedDraft.fields.saveTemplate?'Sí':'No'}`:''}`:undefined;
  useDetailCopyRegistration(!!protectedText,protectedText);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [restoreAttempt, setRestoreAttempt] = useState(0), [restoreError, setRestoreError] = useState('');
  const [ready, setReady] = useState(false), [discardOpen, setDiscardOpen] = useState(false);
  const conflictFocusId=useId(),conflictOrigin=useRef<Element|null|undefined>(undefined),focusConflict=useRef(false),routeActive=useRef(false);
  useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;conflictOrigin.current=undefined;focusConflict.current=false;};},[]));
  useEffect(()=>{if(busy||!focusConflict.current)return;focusConflict.current=false;const origin=conflictOrigin.current;conflictOrigin.current=undefined;if(routeActive.current&&Platform.OS==='web'&&origin!==undefined)focusAttentionFeedback(document.getElementById(conflictFocusId),origin,document);},[busy,restoreError,conflictFocusId]);
  const [feedback, setFeedback] = useState<ReturnType<typeof itemFieldFeedback>>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false), [warrantyOpen, setWarrantyOpen] = useState(false);
  useEffect(() => {
    mounted.current = true; let active = true; setRestoreError(''); setReady(false);
    void drafts.read(scope).then(value => { if (active) { current.current = value; setDraft(value); setReady(true); if (value) setNotice('Borrador recuperada de este dispositivo.'); if (refreshAfterRecovery.current) { refreshAfterRecovery.current = false; onSaved(); } } })
      .catch(() => { if (active) setRestoreError(itemRecoveryWarning); });
    return () => { active = false; mounted.current = false; };
  }, [drafts, scope.actorId, scope.businessId, scope.jobId, restoreAttempt]);
  const commit = (next: ItemDraft) => {
    if(detachedCopy)return;
    current.current = next; setUnconfirmedDraft(next); setDraft(next); setNotice(''); setFeedback(null); setError('');
    void drafts.write(scope, next).then(() => { if (mounted.current && current.current === next) {setUnconfirmedDraft(null);setNotice(draftSavedCopy(Platform.OS));} })
      .catch(e => { if (mounted.current && current.current === next) { if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}else setError(itemErrorMessage(e)); } });
  };
  const update = <K extends keyof ItemFields>(key: K, value: ItemFields[K]) => {
    const d = current.current; if (!d || d.pending || saving.current) return;
    commit({ ...d, fields: { ...d.fields, [key]: value } });
  };
  const save = async () => {
    if (detachedCopy || saving.current || !current.current || (closed && !current.current.pending)) return;
    const retryingPending = !!current.current.pending;
    let sending = false;
    saving.current = true; setBusy(true); setError(''); setNotice(''); setFeedback(null);
    try {
      const d = current.current;
      const pending = d.pending ?? itemRequest(d.fields, scope.businessId, scope.jobId, randomUUID());
      const frozen = { ...d, pending }; current.current = frozen; setUnconfirmedDraft(frozen);setDraft(frozen);
      await drafts.write(scope, frozen); if(mounted.current&&current.current===frozen)setUnconfirmedDraft(null); // Never send an intent that cannot survive interruption.
      sending = true;
      await writer.add(scope, pending);
      sending = false;
      let cleared = false; try { cleared = await drafts.clear(scope, pending.operation_key); } catch { /* The item is confirmed; reread local state before further actions. */ }
      if (cleared === false) { if (mounted.current) { current.current = null; setDraft(null); setReady(false); setRestoreError('El concepto se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.'); refreshAfterRecovery.current = true; resource.retry(); } return; }
      current.current = null;
      if (mounted.current) { setDraft(null); setNotice('Concepto agregado al trabajo.'); resource.retry(); onSaved(); }
    } catch (e) { if (mounted.current) {
      const f = current.current?.pending ? null : itemFieldFeedback(e, current.current?.fields.kind==='service'?serviceFeedbackFields:undefined);
      setFeedback(f); setError(f ? '' : e instanceof ItemError && e.code==='OPERATION_PENDING' ? '' : e instanceof ItemError && e.code === 'VALIDATION_ERROR' && retryingPending ? 'No se pudo confirmar el intento anterior. Conserva el borrador y contacta a soporte antes de modificarlo.' : itemErrorMessage(e));
      if (f && ['description','cost','store','purchasedOn'].includes(f.field)) setPurchaseOpen(true);
      if (f && ['warrantyMonths','coverage','exclusions'].includes(f.field)) setWarrantyOpen(true);
      if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){focusConflict.current=true;current.current=null;setDraft(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');return;}
      if (e instanceof ItemError && current.current?.pending && (e.code === 'JOB_CLOSED' || (sending && !retryingPending && e.code === 'VALIDATION_ERROR'))) { const frozen=current.current;try{const corrected=await drafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!corrected){setReady(false);setRestoreError('El borrador cambió. Vuelve a consultar antes de editar.');}else{current.current=corrected;setDraft(corrected);if(e.code==='JOB_CLOSED'){resource.retry();onSaved();}}}catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar el borrador. Vuelve a consultar.');}} }
    } }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  };
  const summaryHeadingId = useId();
  const totals = resource.data ? itemTotals(resource.data.items) : null;
  const locked = busy || !ready || !!draft?.pending || detachedCopy;
  const entryInput = useRef<{focus:()=>void}>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && draft && !locked && !closed) entryInput.current?.focus();
  }, [draft?.fields.kind]);
  const field = (key: TextFieldKey, label: string, decimal = false, maxLength = 2000, helper?: string) => <ItemInput key={key} label={label}
    inputRef={key === 'name' ? entryInput : undefined}
    value={draft!.fields[key]} onChange={v => update(key, v)} locked={locked} decimal={decimal} maxLength={maxLength}
    multiline={['description','note','coverage','exclusions'].includes(key)} error={feedback?.field===key?feedback.message:undefined} helper={helper} />;
  return <>
    <Section title="Servicios e insumos" headingId={summaryHeadingId}>
      <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry} />
      <View nativeID={conflictFocusId} accessibilityLabel={restoreError||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><AttentionReadState headingId={summaryHeadingId} loading={!ready&&!restoreError} error={restoreError} onRetry={()=>setRestoreAttempt(n=>n+1)}/></View>
      {resource.data ? <>
        <Text variant="titleSmall">Servicios solicitados</Text>
        {resource.data.items.filter(i => i.kind === 'service' && i.service_status === 'requested').map(i => <ItemSummary key={i.id} item={i} deliveredOn={deliveredOn} />)}
        {!resource.data.items.some(i => i.service_status === 'requested') ? <Text variant="bodySmall">Sin servicios solicitados.</Text> : <Text variant="bodySmall">Solicitud registrada; no acredita que el servicio esté realizado.</Text>}
        <Text variant="titleSmall">Servicios realizados</Text>
        {resource.data.items.filter(i => i.kind === 'service' && i.service_status !== 'requested').map(i => <ItemSummary key={i.id} item={i} deliveredOn={deliveredOn} />)}
        {!resource.data.items.some(i => i.kind === 'service' && i.service_status !== 'requested') ? <Text variant="bodySmall">Sin servicios registrados.</Text> : null}
        <Text variant="titleSmall">Materiales e insumos</Text>
        {resource.data.items.filter(i => i.kind === 'material').map(i => <ItemSummary key={i.id} item={i} deliveredOn={deliveredOn} />)}
        {!resource.data.items.some(i => i.kind === 'material') ? <Text variant="bodySmall">Sin insumos registrados.</Text> : null}
      </> : null}
      {detachedCopy&&unconfirmedDraft?<View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para seguir editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{protectedText}</Text><DiscardUnsavedCopyButton focusReturnId={summaryHeadingId} onDiscard={()=>setUnconfirmedDraft(null)}/></View>:null}
      {!draft && ready && !restoreError && resource.data && !closed ? <View style={styles.row}>
        <ActionButton mode="outlined" disabled={detachedCopy} onPress={() => commit({ schema_version: 1, fields: emptyItem('service', owner), pending: null })}>Agregar servicio realizado</ActionButton>
        <ActionButton mode="outlined" disabled={detachedCopy} onPress={() => commit({ schema_version: 1, fields: emptyItem('material'), pending: null })}>Agregar insumo</ActionButton>
      </View> : null}
      {closed ? <Text>El trabajo está cerrado; sus conceptos se conservan para consulta.</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
    </Section>
    {draft ? <Section title={draft.fields.kind === 'service' ? 'Agregar servicio realizado' : 'Agregar insumo'}>
      <DataState error={error}/>
      {draft.pending ? <><Text>Guardado pendiente. Reintenta los mismos datos para evitar duplicados.</Text><PendingTabWarning/></> : null}
      {draft.fields.kind === 'service' && resource.data ? <Accordion title="Elegir servicio del catálogo" titleNumberOfLines={0}>
        <View role="radiogroup" accessibilityLabel="Servicio del catálogo">{resource.data.templates.map(t => <RadioItem key={t.id} label={t.name} value={t.id} disabled={locked}
          status={draft.fields.templateId === t.id ? 'checked' : 'unchecked'} onPress={() => commit({ ...draft, fields: applyServiceTemplate(draft.fields, t) })} />)}</View>
        {!resource.data.templates.length ? <Text>No hay servicios en el catálogo. Borrador el nombre abajo.</Text> : null}
      </Accordion> : null}
      {field('name', draft.fields.kind === 'service' ? 'Servicio *' : 'Insumo o refacción *', false, 200)}
      {draft.fields.kind === 'material' ? <>
        {supplyService?<SupplyPicker service={supplyService} scope={scope} kind="material" disabled={locked} onSelect={(entry,entries)=>{const d=current.current;if(d&&!d.pending&&!saving.current)commit({...d,fields:applySupplyTemplate(d.fields,entry,entries)});}}/>:null}
        <FormFields>{field('quantity', 'Cantidad *', true, 12)}{field('unit', 'Unidad *', false, 40)}</FormFields>
        <MaterialOptions suppliedBy={draft.fields.suppliedBy} materialStatus={draft.fields.materialStatus} disabled={locked}
          onSupplyChange={v => update('suppliedBy', v)} onStatusChange={v => update('materialStatus', v)} />
        {feedback?.field==='suppliedBy'||feedback?.field==='materialStatus'?<HelperText type="error" accessibilityRole="alert">{feedback.message}</HelperText>:null}
        <Accordion title="Compra y detalles (opcional)" titleNumberOfLines={0} expanded={purchaseOpen} onPress={()=>setPurchaseOpen(v=>!v)}>
        <View style={styles.gap}>
        {field('description', 'Descripción del insumo')}
        {field('cost', 'Costo unitario', true, 14, 'Costo de compra interno, en MXN.')}
        {supplyService?<SupplyPicker service={supplyService} scope={scope} kind="store" disabled={locked} onSelect={entry=>update('store',entry.name)}/>:null}
        {field('store', 'Tienda de compra', false, 200)}{field('purchasedOn', 'Fecha de compra', false, 10, 'Formato: AAAA-MM-DD.')}
        </View>
        </Accordion>
      </> : null}
      {field('price', draft.fields.kind === 'service' ? 'Precio de mano de obra (MXN)' : 'Precio unitario', true, 14, draft.fields.kind === 'material' ? 'Precio al cliente, en MXN.' : undefined)}
      <Text>Vacío: precio pendiente. 0: sin cargo registrado.</Text>
      <OptionalNote value={draft.fields.note} onChange={v => update('note', v)} disabled={locked} error={feedback?.field==='note'} errorMessage={feedback?.field==='note'?feedback.message:undefined} />
      <Accordion title={draft.fields.kind === 'service' ? 'Garantía de mano de obra' : 'Garantía de la tienda'} titleNumberOfLines={0} expanded={warrantyOpen} onPress={()=>setWarrantyOpen(v=>!v)}>
        <View style={styles.gap}>
        <Text>{draft.fields.kind === 'service' ? 'Inicia al entregar el trabajo, no al agregar el servicio.' : 'Inicia en la fecha de compra; no se inventa una fecha si falta.'}</Text>
        {field('warrantyMonths', 'Duración en meses', true, 3)}{field('coverage', 'Qué cubre')}{field('exclusions', 'Condiciones / exclusiones')}
        </View>
      </Accordion>
      {draft.fields.kind === 'service' && owner && !draft.fields.templateId ? <CheckItem label="Guardar también en catálogo de servicios" status={draft.fields.saveTemplate ? 'checked' : 'unchecked'} disabled={locked} onPress={() => update('saveTemplate', !draft.fields.saveTemplate)} /> : null}
      <WorkFormActions embedded>
        <ActionButton mode="contained" loading={busy} disabled={busy || !ready || detachedCopy || (!draft.pending && closed)} onPress={() => {if(Platform.OS==='web')conflictOrigin.current=document.activeElement;void save();}}>{draft.pending ? 'Reintentar guardado' : 'Guardar concepto'}</ActionButton>
        {!draft.pending ? <ActionButton disabled={busy || !ready || detachedCopy} onPress={() => setDiscardOpen(true)}>Descartar borrador</ActionButton> : null}
      </WorkFormActions>
    </Section> : null}
    {loadedEditorScope===editorScope ? <ServiceEditor items={resource.data?.items??[]} templates={resource.data?.templates??[]} available={!!resource.data&&!resource.loading&&!resource.error} writer={writer} drafts={serviceDrafts} scope={scope} closed={closed} onSaved={() => { resource.retry(); onSaved(); }} /> : null}
    {loadedEditorScope===editorScope ? <MaterialEditor items={resource.data?.items??[]} available={!!resource.data&&!resource.loading&&!resource.error} writer={writer} drafts={materialDrafts} scope={scope} closed={closed} onSaved={() => { resource.retry(); onSaved(); }} /> : null}
    {totals ? <Section title="Importes registrados">
      <Text>Mano de obra: {money(totals.services)}</Text><Text>Insumos al cliente: {money(totals.materials)}</Text>
      <Text variant="labelSmall">Total registrado</Text><Text variant="titleLarge">{money(totals.total)}</Text>
      {totals.pending ? <Text>{totals.pending} {totals.pending===1?'concepto':'conceptos'} con precio pendiente. El total aún no está completo.</Text> : null}
      <Accordion title="Qué incluye este total" titleNumberOfLines={0}><Text variant="bodySmall">Incluye importes de servicios solicitados y realizados. No acredita autorización ni ejecución. No representa pagos, saldo ni una factura. El costo de compra interno no se suma al cliente.</Text></Accordion>
    </Section> : null}
    {timezone&&!onWarrantyItems?<WarrantyPanel items={resource.data?.items??[]} available={!!resource.data&&!resource.loading&&!resource.error} timezone={timezone}
      deliveredOn={deliveredOn??null} deliveryReady={deliveryReady} cancelled={cancelled}/>:null}
    <Portal><Dialog visible={discardOpen} focusReturnId={summaryHeadingId} dismissable={!busy} onDismiss={() => { if (!busy) setDiscardOpen(false); }}>
      <Dialog.Title>Descartar borrador</Dialog.Title><Dialog.Content><Text>Se eliminará únicamente este borrador. Los conceptos guardados no cambian.</Text></Dialog.Content>
      <Dialog.Actions><ActionButton disabled={busy} onPress={() => setDiscardOpen(false)}>Conservar borrador</ActionButton>
        <ActionButton disabled={busy} onPress={() => {
          if (saving.current || current.current?.pending) return;
          saving.current = true; setBusy(true);
          void drafts.discardIfUnchanged(scope,current.current!).then(removed => { if(mounted.current&&!removed){setDiscardOpen(false);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');return;}current.current = null; if (mounted.current) { setUnconfirmedDraft(null);setDraft(null); setDiscardOpen(false); setNotice('Borrador descartada. Los conceptos registrados no cambiaron.'); } })
            .catch(e => { if (mounted.current) { setDiscardOpen(false); setError(itemErrorMessage(e)); } })
            .finally(() => { saving.current = false; if (mounted.current) setBusy(false); });
        }}>Descartar borrador</ActionButton></Dialog.Actions>
    </Dialog></Portal>
  </>;
}
