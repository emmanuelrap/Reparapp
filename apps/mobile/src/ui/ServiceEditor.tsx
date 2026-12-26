import {PendingTabWarning} from './PendingTabWarning';
import {itemRecoveryWarning} from './draft-storage-copy';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {longTextWrap} from './text-wrap';
import { Accordion } from './Accordion';
import {DraftEditSession} from '../data/draft-edit-session';
import {ItemEditConflictCopy,itemEditConflictText} from './ItemEditConflictCopy';
import {AttentionReadState} from './AttentionReadState';
import { Dialog } from './AppDialog';
import { OptionalNote } from './OptionalNote';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, View } from 'react-native';
import { List, Portal, Text } from 'react-native-paper';
import { ItemInput } from './ItemInput';
import { itemFieldFeedback, serviceFeedbackFields } from './field-feedback';
import { FormFields, RecordAction } from './forms';
import { randomUUID } from 'expo-crypto';
import { ItemError, itemErrorMessage, money, type ServiceTemplate, type JobItem } from '../domain/job-items';
import { fieldsFromService, serviceEditRequest, selectServiceEditTemplate, type ServiceEditFields } from '../domain/service-edit';
import { ServiceEditDraftStore, type ServiceEditDraft } from '../data/service-edit-drafts';
import type { ItemScope } from '../data/job-item-drafts';
import type { SupabaseJobItems } from '../data/supabase-job-items';
import { ActionButton, DataState } from './components';
import { Section, styles } from './shared';
export function ServiceEditor({items,templates,writer,drafts,scope,closed,onSaved,available=true}:{items:JobItem[];templates:ServiceTemplate[];writer:SupabaseJobItems;drafts:ServiceEditDraftStore;scope:ItemScope;closed:boolean;onSaved:()=>void;available?:boolean}) {
 const headingId=useId();
 const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);
 const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:ServiceEditDraft}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const [unconfirmedDraft,setUnconfirmedDraft]=useState<ServiceEditDraft|null>(null);
 const protectedText=[copyActive?'Servicio\n'+itemEditConflictText(conflictCopy.draft.fields,'service'):undefined,unconfirmedDraft?'Servicio\n'+itemEditConflictText(unconfirmedDraft.fields,'service'):undefined].filter(Boolean).join('\n\n')||undefined;
 useDetailCopyRegistration(!!protectedText,protectedText);
 const [draft,setDraft]=useState<ServiceEditDraft|null>(null),current=useRef<ServiceEditDraft|null>(null);
 const nameInput=useRef<{focus:()=>void}>(null);
 const routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;};},[]));
 useEffect(()=>{if(Platform.OS==='web'&&routeActive.current&&document.activeElement===document.body&&available&&draft&&!draft.pending&&!closed)nameInput.current?.focus();},[draft?.itemId,closed,available]);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[restoreError,setRestoreError]=useState(''),[attempt,setAttempt]=useState(0),[notice,setNotice]=useState('');
 const [dialog,setDialog]=useState<'perform'|'discard'|'reload'|null>(null);
 const [templateChoice,setTemplateChoice]=useState<ServiceTemplate|null>(null);
 const [validationAttempt,setValidationAttempt]=useState(0);
 const [catalogOpen,setCatalogOpen]=useState(false);
 const [warrantyOpen,setWarrantyOpen]=useState(false),[feedback,setFeedback]=useState<ReturnType<typeof itemFieldFeedback>>(null);
 const saving=useRef(false),mounted=useRef(true),refreshAfterRecovery=useRef(false);
 useEffect(()=>{if(closed)setDialog(d=>d==='perform'?null:d);},[closed]);
 useEffect(()=>{mounted.current=true;let active=true;setReady(false);setRestoreError('');void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}}).catch(()=>{if(active)setRestoreError(itemRecoveryWarning);});return()=>{active=false;mounted.current=false;};},[editorDrafts,scope.actorId,scope.businessId,scope.jobId,attempt]);
 const commit=(d:ServiceEditDraft)=>{current.current=d;setUnconfirmedDraft(d);setDraft(d);setNotice('');setError('');setFeedback(null);void editorDrafts.write(scope,d).then(()=>{if(mounted.current&&current.current===d){setUnconfirmedDraft(null);setNotice('Borrador de edición guardado.');}}).catch(e=>{if(mounted.current&&current.current===d){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}else setError(itemErrorMessage(e));}});};
 const start=(i:JobItem)=>{if(!available||copyActive)return;setCatalogOpen(false);commit({schema_version:1,itemId:i.id,expectedVersion:i.item_version??1,originalStatus:i.service_status==='requested'?'requested':'performed',fields:fieldsFromService(i),pending:null});};
 const save=async(perform=false)=>{
  if(!available||copyActive||saving.current||!ready||!current.current||closed&&!current.current.pending)return;const retryingPending=!!current.current.pending;saving.current=true;setBusy(true);setError('');setNotice('');setFeedback(null);setDialog(null);
  try{const d=current.current;const pending=d.pending??serviceEditRequest(d.fields,{business_id:scope.businessId,job_id:scope.jobId,item_id:d.itemId,expected_item_version:d.expectedVersion,operation_key:randomUUID(),service_status:perform?'performed':d.originalStatus});
   const frozen={...d,pending};current.current=frozen;setDraft(frozen);await editorDrafts.write(scope,frozen);if(mounted.current&&current.current===frozen)setUnconfirmedDraft(null);
   await writer.edit(scope,pending);let cleared=false;try{cleared=await editorDrafts.clear(scope,pending.operation_key);}catch{/* The change is confirmed; reread local state before further edits. */}if(cleared===false){if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('El cambio se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');refreshAfterRecovery.current=true;}return;}
   if(mounted.current){current.current=null;setDraft(null);setNotice('Servicio actualizado sin duplicarlo.');onSaved();}
  }catch(e){if(mounted.current){const f=itemFieldFeedback(e,serviceFeedbackFields);setFeedback(f);if(f)setValidationAttempt(value=>value+1);if(f&&['warrantyMonths','coverage','exclusions'].includes(f.field))setWarrantyOpen(true);setError(f?'':e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'La edición de servicios aún no está habilitada. Conserva tu borrador y contacta a soporte.':e instanceof ItemError&&e.code==='JOB_CLOSED'?'El trabajo está entregado o cancelado. El servicio y tu borrador se conservan.':itemErrorMessage(e));
   if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&current.current?.pending && 'service_template_id' in current.current.pending)setError('No se aceptó el cambio del servicio. Revisa los datos y el servicio seleccionado. El borrador se conserva.');
   if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending){setFeedback(null);setError('No se pudo confirmar el intento anterior. Conserva el borrador y contacta a soporte antes de modificarlo.');}
   if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('El borrador cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}if(e instanceof ItemError&&['VALIDATION_ERROR','VERSION_CONFLICT','INVALID_TRANSITION','REFERENCE_UNAVAILABLE','JOB_CLOSED'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&retryingPending)&&current.current?.pending){const frozen=current.current;try{const d=await editorDrafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!d){setReady(false);setRestoreError('El borrador cambió. Vuelve a consultar antes de editar.');}else{current.current=d;setDraft(d);if(e.code==='VERSION_CONFLICT'||e.code==='REFERENCE_UNAVAILABLE'||e.code==='JOB_CLOSED')onSaved();}}catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar el borrador. Vuelve a consultar.');}}}
  }}finally{saving.current=false;if(mounted.current)setBusy(false);}
 };
 const locked=busy||!ready||!!draft?.pending||closed||!available||copyActive;
 const currentItem=items.find(i=>i.id===draft?.itemId&&i.kind==='service');
 const selectedTemplateId=draft?.fields.templateId ?? currentItem?.service_template_id ?? '';
 const selectedTemplate=templates.find(t=>t.id===selectedTemplateId);
 const field=(key:Exclude<keyof ServiceEditFields,'templateId'>,label:string,maxLength=2000)=> <ItemInput key={key} validationAttempt={validationAttempt} inputRef={key==='name'?nameInput:undefined} label={label} value={draft!.fields[key]} locked={locked} maxLength={maxLength}
  decimal={key==='price'||key==='warrantyMonths'} multiline={['description','note','coverage','exclusions'].includes(key)} error={feedback?.field===key?feedback.message:undefined}
  onChange={v=>{if(current.current&&!locked)commit({...current.current,fields:{...current.current.fields,[key]:v}});}} />;
 if(!available)return conflictCopy?.scope===copyScope?<Section title="Editar servicio registrado" headingId={headingId}><ItemEditConflictCopy fields={conflictCopy.draft.fields} kind="service" focusReturnId={headingId} onClose={()=>setConflictCopy(null)}/></Section>:unconfirmedDraft?<Section title="Borrador sin guardar" headingId={headingId}><Text>No se confirmó el borrador. Puedes copiarlo mientras vuelve a estar disponible la edición.</Text><Text selectable style={longTextWrap}>{protectedText}</Text></Section>:null;
 if(ready&&!draft&&!restoreError&&!error&&!notice&&conflictCopy?.scope!==copyScope&&(closed||!items.some(i=>i.kind==='service')))return null;
 return <Section title="Editar servicio registrado" headingId={headingId}>
  <AttentionReadState headingId={headingId} loading={!ready&&!restoreError} error={restoreError} onRetry={()=>setAttempt(n=>n+1)} />
  {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}
  <DataState error={error}/>
  {conflictCopy?.scope===copyScope?<ItemEditConflictCopy fields={conflictCopy.draft.fields} kind="service" focusReturnId={headingId} onClose={()=>setConflictCopy(null)}/>:null}
  {!draft&&ready&&!items.some(i=>i.kind==='service')?<Text variant="bodySmall">No hay servicios para editar. Agrega un servicio al trabajo primero.</Text>:null}
  {!draft&&ready&&!closed?items.filter(i=>i.kind==='service').map(i=><RecordAction key={i.id} label={i.name} description="Editar servicio" accessibilityLabel={`Editar servicio: ${i.name}`} disabled={copyActive} onPress={()=>start(i)}/>):null}
  {draft?<>
   <Text variant="bodySmall">{draft.originalStatus==='requested'?'Servicio solicitado':'Servicio realizado'} · Versión {draft.expectedVersion}</Text>
   {draft.pending?<><Text>Guardado pendiente: reintenta los mismos datos. No se creará otro servicio.</Text><PendingTabWarning/></>:null}
   {currentItem&&(currentItem.item_version??1)!==draft.expectedVersion?<Text>Hay una versión nueva. Revisa el servicio y usa los datos actuales antes de guardar.</Text>:null}
   <Text variant="bodySmall">{selectedTemplateId ? `Catálogo: ${selectedTemplate?.name ?? 'Servicio vinculado'}` : 'Servicio personalizado'}</Text>
   <Accordion title="Cambiar por uno del catálogo" titleNumberOfLines={0} expanded={catalogOpen} onPress={()=>setCatalogOpen(v=>!v)}>
    {templates.map(t=><RecordAction key={t.id} label={t.name} accessibilityLabel={`Cambiar por servicio: ${t.name}`} disabled={locked} onPress={()=>{if(!saving.current&&!current.current?.pending&&!closed)setTemplateChoice(t);}}/>)}
    {!templates.length?<Text variant="bodySmall">No hay servicios en el catálogo. Puedes editar los datos de este servicio.</Text>:null}
   </Accordion>
   {selectedTemplateId?<ActionButton disabled={locked} onPress={()=>{if(current.current&&!locked)commit({...current.current,fields:{...current.current.fields,templateId:''}});}}>Dejar como personalizado</ActionButton>:null}
   <FormFields>{field('name','Nombre del servicio *',200)}{field('price','Mano de obra (MXN)',14)}</FormFields>
   <Text variant="bodySmall">Vacío: precio pendiente. 0: sin cargo.</Text><OptionalNote key={draft.itemId} value={draft.fields.note} disabled={locked} onChange={note=>{
    if(current.current&&!locked)commit({...current.current,fields:{...current.current.fields,note}});
   }} error={feedback?.field==='note'} errorMessage={feedback?.field==='note'?feedback.message:undefined} />
   <Accordion title="Condiciones de garantía de mano de obra" titleNumberOfLines={0} expanded={warrantyOpen} onPress={()=>setWarrantyOpen(v=>!v)}><View style={styles.gap}><Text variant="bodySmall">Inicia en entrega efectiva, no al marcar realizado.</Text>{field('warrantyMonths','Duración en meses',3)}{field('coverage','Qué cubre')}{field('exclusions','Condiciones / exclusiones')}</View></Accordion>
   <ActionButton mode="contained" loading={busy} disabled={copyActive||busy||!ready||(!draft.pending&&closed)} onPress={()=>void save()}>{draft.pending?'Reintentar edición':'Guardar cambios'}</ActionButton>
   {!draft.pending&&draft.originalStatus==='requested'?<ActionButton mode="outlined" disabled={copyActive||busy||!ready||closed} onPress={()=>setDialog('perform')}>Guardar y marcar realizado</ActionButton>:null}
   {!draft.pending?<Accordion title="Otras opciones de edición" titleNumberOfLines={0}><View style={styles.row}><ActionButton disabled={copyActive||busy||!ready||!currentItem} onPress={()=>setDialog('reload')}>Usar datos actuales</ActionButton><ActionButton disabled={copyActive||busy||!ready} onPress={()=>setDialog('discard')}>Descartar edición</ActionButton></View></Accordion>:null}
  </>:null}
  <Portal><Dialog visible={templateChoice!==null} dismissable={!busy} onDismiss={()=>setTemplateChoice(null)}>
   <Dialog.Title>Cambiar servicio</Dialog.Title>
   <Dialog.Content><Text>Se copiarán el nombre, descripción, precio y garantía de {templateChoice?.name}. Se reemplazarán esos datos del borrador; la nota y el estado se conservan. El cambio no se guarda hasta pulsar Guardar cambios.</Text>
    {templateChoice?<Text>Precio: {templateChoice.unit_price_cents===null?'Pendiente':money(templateChoice.unit_price_cents)} · Garantía: {templateChoice.warranty_months===null?'Pendiente':`${templateChoice.warranty_months} meses`}</Text>:null}
   </Dialog.Content>
   <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setTemplateChoice(null)}>Conservar servicio</ActionButton><ActionButton disabled={locked} onPress={()=>{
    const d=current.current;if(!d||d.pending||saving.current||closed||!templateChoice)return;
    try{commit({...d,fields:selectServiceEditTemplate(d.fields,templateChoice,scope.businessId)});setCatalogOpen(false);setTemplateChoice(null);}catch(e){setTemplateChoice(null);setError(itemErrorMessage(e));}
   }}>Usar este servicio</ActionButton></Dialog.Actions>
  </Dialog><Dialog visible={dialog!==null&&(dialog!=='perform'||!closed)} dismissable={!busy} onDismiss={()=>setDialog(null)}>
   <Dialog.Title>{dialog==='perform'?'Confirmar servicio realizado':dialog==='reload'?'Reemplazar borrador':'Descartar edición'}</Dialog.Title>
   <Dialog.Content>{draft?<Text variant="titleSmall">{currentItem?.name??draft.fields.name}</Text>:null}<Text>{dialog==='perform'?'Confirma que el servicio se realizó. Se guardarán estos cambios sobre el mismo registro; la garantía no empieza todavía.':dialog==='reload'?'Se reemplazarán tus cambios por la versión actual del servicio.':'Se borrará solo esta edición local; el servicio registrado no cambia.'}</Text></Dialog.Content>
   <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDialog(null)}>Conservar edición</ActionButton><ActionButton disabled={busy} onPress={()=>{
    if(dialog==='perform'){void save(true);return;}if(copyActive||saving.current||current.current?.pending)return;
    if(dialog==='reload'){const expected=current.current;if(!expected||!currentItem)return;const next:ServiceEditDraft={schema_version:1,itemId:currentItem.id,expectedVersion:currentItem.item_version??1,originalStatus:currentItem.service_status==='requested'?'requested':'performed',fields:fieldsFromService(currentItem),pending:null};saving.current=true;setBusy(true);setDialog(null);void editorDrafts.replaceIfUnchanged(scope,expected,next).then(replaced=>{if(!mounted.current)return;if(!replaced){current.current=null;setDraft(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo reemplazamos; vuelve a consultar.');return;}current.current=next;setUnconfirmedDraft(null);setDraft(next);setCatalogOpen(false);setFeedback(null);setError('');setNotice('Datos actuales cargados en la edición.');}).catch(()=>{if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('No se pudo confirmar el estado de el borrador. Vuelve a consultar.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});return;}
    saving.current=true;setBusy(true);void editorDrafts.discardIfUnchanged(scope,current.current!).then(removed=>{if(mounted.current&&!removed){current.current=null;setDraft(null);setDialog(null);setReady(false);setRestoreError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');return;}if(mounted.current){current.current=null;setUnconfirmedDraft(null);setDraft(null);setDialog(null);setNotice('Edición descartada. El servicio registrado no cambió.');}}).catch(e=>{if(mounted.current){setDialog(null);setError(itemErrorMessage(e));}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
   }}>{dialog==='perform'?'Marcar realizado':dialog==='reload'?'Usar datos actuales':'Descartar edición'}</ActionButton></Dialog.Actions>
  </Dialog></Portal>
 </Section>;
}
