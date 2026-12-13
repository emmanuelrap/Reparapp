import {PendingTabWarning} from './PendingTabWarning';
import {itemRecoveryWarning} from './draft-storage-copy';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import {longTextWrap} from './text-wrap';
import { Accordion } from './Accordion';
import {DraftEditSession} from '../data/draft-edit-session';
import {ItemEditConflictCopy,itemEditConflictText} from './ItemEditConflictCopy';
import {AttentionReadState} from './AttentionReadState';
import { Dialog } from './AppDialog';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { List, Portal, Text } from 'react-native-paper';
import { randomUUID } from 'expo-crypto';
import { ItemError, lineTotal, money, type JobItem } from '../domain/job-items';
import { fieldsFromMaterial, materialEditRequest, materialEditErrorMessage, type MaterialEditFields } from '../domain/material-edit';
import type { MaterialEditDraftStore, MaterialEditDraft } from '../data/material-edit-drafts';
import type { ItemScope } from '../data/job-item-drafts';
import type { SupabaseJobItems } from '../data/supabase-job-items';
import { ActionButton, DataState } from './components';
import { ItemInput } from './ItemInput';
import { MaterialOptions } from './MaterialOptions';
import { OptionalNote } from './OptionalNote';
import { Section, styles } from './shared';
import { FieldFeedback as HelperText, FormFields, RecordAction } from './forms';
import { itemFieldFeedback, itemFieldMessages } from './field-feedback';

type TextField = Exclude<keyof MaterialEditFields,'suppliedBy'|'materialStatus'>;
const validationMessages = itemFieldMessages;

export function MaterialEditor({items,writer,drafts,scope,closed,onSaved,available=true}: {
  items:JobItem[]; writer:SupabaseJobItems; drafts:MaterialEditDraftStore; scope:ItemScope; closed:boolean; onSaved:()=>void; available?:boolean;
}) {
  const headingId=useId();
  const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);
  const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
  const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:MaterialEditDraft}|null>(null);
  const copyActive=conflictCopy?.scope===copyScope;
  const [unconfirmedDraft,setUnconfirmedDraft]=useState<MaterialEditDraft|null>(null);
 const protectedText=[copyActive?'Insumo\n'+itemEditConflictText(conflictCopy.draft.fields,'material'):undefined,unconfirmedDraft?'Insumo\n'+itemEditConflictText(unconfirmedDraft.fields,'material'):undefined].filter(Boolean).join('\n\n')||undefined;
 useDetailCopyRegistration(!!protectedText,protectedText);
  const [draft,setDraft]=useState<MaterialEditDraft|null>(null), current=useRef<MaterialEditDraft|null>(null);
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [restoreError,setRestoreError]=useState(''),[attempt,setAttempt]=useState(0),[fieldError,setFieldError]=useState<keyof MaterialEditFields|null>(null);
  const [purchaseOpen,setPurchaseOpen]=useState(false),[warrantyOpen,setWarrantyOpen]=useState(false),[dialog,setDialog]=useState<'discard'|'reload'|null>(null);
  const [validationAttempt,setValidationAttempt]=useState(0);
  const saving=useRef(false),mounted=useRef(true),refreshAfterRecovery=useRef(false);
  useEffect(()=>{
    mounted.current=true;let active=true;setReady(false);setRestoreError('');
    void editorDrafts.initialize(scope).then(d=>{if(active){current.current=d;setDraft(d);setReady(true);if(d)setNotice('Edición recuperada de este dispositivo.');if(refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}})
      .catch(()=>{if(active)setRestoreError(itemRecoveryWarning);});
    return ()=>{active=false;mounted.current=false;};
  },[editorDrafts,scope.actorId,scope.businessId,scope.jobId,attempt]);
  const commit=(d:MaterialEditDraft)=>{
    current.current=d;setUnconfirmedDraft(d);setDraft(d);setError('');setFieldError(null);setNotice('');
    void editorDrafts.write(scope,d).then(()=>{if(mounted.current&&current.current===d){setUnconfirmedDraft(null);setNotice('Borrador de edición guardado.');}})
      .catch(e=>{if(mounted.current&&current.current===d){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('La captura cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}else setError(materialEditErrorMessage(e));}});
  };
  const start=(item:JobItem)=>{
    if(!available||copyActive||saving.current||current.current?.pending)return;
    setPurchaseOpen(false);setWarrantyOpen(false);
    commit({schema_version:1,itemId:item.id,expectedVersion:item.item_version??1,fields:fieldsFromMaterial(item),pending:null});
  };
  const locked=busy||!ready||!!draft?.pending||closed||!available||copyActive;
  const update=<K extends keyof MaterialEditFields>(key:K,value:MaterialEditFields[K])=>{
    if(current.current&&!saving.current&&!locked)commit({...current.current,fields:{...current.current.fields,[key]:value}});
  };
  const save=async()=>{
    if(!available||copyActive||saving.current||!ready||!current.current||(!current.current.pending&&closed))return;
    const retryingPending=!!current.current.pending;
    saving.current=true;setBusy(true);setError('');setNotice('');setFieldError(null);
    try {
      const d=current.current;
      const pending=d.pending??materialEditRequest(d.fields,{business_id:scope.businessId,job_id:scope.jobId,item_id:d.itemId,expected_item_version:d.expectedVersion,operation_key:randomUUID()});
      const frozen={...d,pending};current.current=frozen;setDraft(frozen);
      await editorDrafts.write(scope,frozen);if(mounted.current&&current.current===frozen)setUnconfirmedDraft(null); // Do not send an intention that cannot survive interruption.
      const result=await writer.editMaterial(scope,pending);
      let cleared=false;try{cleared=await editorDrafts.clear(scope,pending.operation_key);}catch{/* The change is confirmed; reread local state before further edits. */}if(cleared===false){if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('El cambio se confirmó, pero no se pudo confirmar el estado de la captura local. Vuelve a consultar.');refreshAfterRecovery.current=true;}return;}
      if(mounted.current){current.current=null;setDraft(null);setNotice(result.changed?'Insumo actualizado sin duplicarlo.':'El insumo ya tenía estos datos.');onSaved();}
    }catch(e){if(mounted.current){
      const field=itemFieldFeedback(e)?.field;
      if(field){setFieldError(field);setValidationAttempt(value=>value+1);if(['description','cost','store','purchasedOn'].includes(field))setPurchaseOpen(true);if(['warrantyMonths','coverage','exclusions'].includes(field))setWarrantyOpen(true);}
      else setError(e instanceof ItemError&&e.code==='VALIDATION_ERROR'?'Revisa los datos del insumo antes de guardar.':materialEditErrorMessage(e));
      if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&retryingPending){setFieldError(null);setError('No se pudo confirmar el intento anterior. Conserva la captura y contacta a soporte antes de modificarla.');}
      if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setDialog(null);setError('');setReady(false);setRestoreError('La captura cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');}
      if(e instanceof ItemError&&['VALIDATION_ERROR','VERSION_CONFLICT','REFERENCE_UNAVAILABLE','JOB_CLOSED'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&retryingPending)&&current.current?.pending){
        const frozen=current.current;try{const corrected=await editorDrafts.releasePending(scope,frozen.pending!.operation_key);if(!mounted.current||current.current!==frozen)return;if(!corrected){setReady(false);setRestoreError('La captura cambió. Vuelve a consultar antes de editar.');}else{current.current=corrected;setDraft(corrected);if(e.code!=='VALIDATION_ERROR')onSaved();}}
        catch{if(mounted.current&&current.current===frozen){setReady(false);setRestoreError('No se pudo confirmar la captura. Vuelve a consultar.');}}
      }
    }}finally{saving.current=false;if(mounted.current)setBusy(false);}
  };
  const currentItem=items.find(i=>i.id===draft?.itemId&&i.kind==='material');
  const field=(key:TextField,label:string,maxLength=2000,decimal=false,helper?:string)=><ItemInput key={key} validationAttempt={validationAttempt} label={label} value={draft!.fields[key]}
    onChange={v=>update(key,v)} locked={locked} decimal={decimal} multiline={['description','coverage','exclusions'].includes(key)} maxLength={maxLength}
    error={fieldError===key?validationMessages[key]:undefined} helper={helper}/>;
  let preview:string|null=null;
  if(draft){try {
    const request=materialEditRequest(draft.fields,{business_id:scope.businessId,job_id:scope.jobId,item_id:draft.itemId,expected_item_version:draft.expectedVersion,operation_key:draft.itemId});
    const total=lineTotal(request);preview=total===null?'Importe al cliente pendiente':`Importe de este insumo: ${money(total)}`;
  }catch{/* Partial input remains a draft; show errors only after submission. */}}
  if(!available)return conflictCopy?.scope===copyScope?<Section title="Editar insumo registrado" headingId={headingId}><ItemEditConflictCopy fields={conflictCopy.draft.fields} kind="material" focusReturnId={headingId} onClose={()=>setConflictCopy(null)}/></Section>:unconfirmedDraft?<Section title="Captura sin guardar" headingId={headingId}><Text>No se confirmó la captura local. Puedes copiarla mientras vuelve a estar disponible la edición.</Text><Text selectable style={longTextWrap}>{protectedText}</Text></Section>:null;
  if(ready&&!draft&&!restoreError&&!error&&!notice&&conflictCopy?.scope!==copyScope&&(closed||!items.some(i=>i.kind==='material')))return null;
  return <Section title="Editar insumo registrado" headingId={headingId}>
    <AttentionReadState headingId={headingId} loading={!ready&&!restoreError} error={restoreError} onRetry={()=>setAttempt(n=>n+1)}/>
    <DataState error={error}/>
    {conflictCopy?.scope===copyScope?<ItemEditConflictCopy fields={conflictCopy.draft.fields} kind="material" focusReturnId={headingId} onClose={()=>setConflictCopy(null)}/>:null}
    {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}
    {closed?<Text>Trabajo cerrado: los insumos son de consulta. Una intención pendiente solo permite reintentar los mismos datos.</Text>:null}
    {!draft&&ready&&!items.some(i=>i.kind==='material')?<Text variant="bodySmall">{closed?'No se registraron insumos en este trabajo.':'No hay insumos para editar. Agrega uno al trabajo primero.'}</Text>:null}
    {!draft&&ready&&!closed?items.filter(i=>i.kind==='material').map(i=><RecordAction key={i.id} label={i.name} description="Editar insumo" accessibilityLabel={`Editar insumo: ${i.name}`} disabled={copyActive} onPress={()=>start(i)}/>):null}
    {draft?<>
      <Text variant="bodyLarge">Insumo: {currentItem?.name??draft.fields.name}</Text>
      {draft.pending?<><Text>Guardado pendiente: reintenta los mismos datos. No se creará otro insumo.</Text><PendingTabWarning/></>:null}
      {currentItem&&(currentItem.item_version??1)!==draft.expectedVersion?<Text>Otra persona cambió este insumo. Usa los datos actuales para revisar antes de guardar.</Text>:null}
      {field('name','Insumo o refacción *',200)}<FormFields>{field('quantity','Cantidad *',12,true)}{field('unit','Unidad *',40)}</FormFields>
      {field('price','Precio unitario',14,true,'Precio al cliente, en MXN.')}
      <Text variant="bodySmall">Vacío: precio pendiente. 0: sin cargo.</Text>{preview?<Text>{preview}</Text>:null}
      <MaterialOptions suppliedBy={draft.fields.suppliedBy} materialStatus={draft.fields.materialStatus} disabled={locked}
        onSupplyChange={v=>update('suppliedBy',v)} onStatusChange={v=>update('materialStatus',v)}/>
      {fieldError==='suppliedBy'||fieldError==='materialStatus'?<HelperText type="error" accessibilityRole="alert">{validationMessages[fieldError]}</HelperText>:null}
      <Accordion title="Compra y detalles (opcional)" expanded={purchaseOpen} onPress={()=>setPurchaseOpen(v=>!v)}>
        <View style={styles.gap}>
          {field('description','Descripción del insumo')}{field('cost','Costo unitario',14,true,'Costo de compra interno, en MXN.')}
          {field('store','Tienda de compra',200)}{field('purchasedOn','Fecha de compra',10,false,'Formato: AAAA-MM-DD.')}
          <Text variant="bodySmall">El costo de compra no se suma al cliente.</Text>
        </View>
      </Accordion>
      <OptionalNote key={draft.itemId} value={draft.fields.note} onChange={v=>update('note',v)} disabled={locked} error={fieldError==='note'} errorMessage={fieldError==='note'?validationMessages.note:undefined}/>
      <Accordion title="Garantía de la tienda" expanded={warrantyOpen} onPress={()=>setWarrantyOpen(v=>!v)}>
        <View style={styles.gap}>
          <Text variant="bodySmall">Inicia en la fecha de compra, no en la entrega al cliente.</Text>
          {field('warrantyMonths','Duración en meses',3,true)}{field('coverage','Qué cubre')}{field('exclusions','Condiciones / exclusiones')}
        </View>
      </Accordion>
      <ActionButton mode="contained" loading={busy} disabled={copyActive||busy||!ready||(!draft.pending&&closed)} onPress={()=>void save()}>{draft.pending?'Reintentar edición':'Guardar cambios'}</ActionButton>
      {!draft.pending?<Accordion title="Otras opciones de edición" titleNumberOfLines={0}><View style={styles.row}><ActionButton disabled={copyActive||busy||!ready||!currentItem} onPress={()=>setDialog('reload')}>Usar datos actuales</ActionButton>
        <ActionButton disabled={copyActive||busy||!ready} onPress={()=>setDialog('discard')}>Descartar edición</ActionButton></View></Accordion>:null}
    </>:null}
    <Portal><Dialog visible={dialog!==null} dismissable={!busy} onDismiss={()=>setDialog(null)}>
      <Dialog.Title>{dialog==='reload'?'Reemplazar edición de insumo':'Descartar edición de insumo'}</Dialog.Title>
      <Dialog.Content>{draft?<Text variant="titleSmall">{currentItem?.name??draft.fields.name}</Text>:null}<Text>{dialog==='reload'?'Se reemplazarán tus cambios por los datos actuales del insumo. Después puedes volver a editarlos.':'Se eliminará solo el borrador de esta edición. El insumo registrado no cambia.'}</Text></Dialog.Content>
      <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDialog(null)}>Conservar edición</ActionButton><ActionButton disabled={busy} onPress={()=>{
        if(copyActive||saving.current||current.current?.pending)return;
        if(dialog==='reload'){const expected=current.current;if(!expected||!currentItem)return;const next:MaterialEditDraft={schema_version:1,itemId:currentItem.id,expectedVersion:currentItem.item_version??1,fields:fieldsFromMaterial(currentItem),pending:null};saving.current=true;setBusy(true);setDialog(null);void editorDrafts.replaceIfUnchanged(scope,expected,next).then(replaced=>{if(!mounted.current)return;if(!replaced){current.current=null;setDraft(null);setReady(false);setRestoreError('La captura cambió en otra pantalla. No la reemplazamos; vuelve a consultar.');return;}current.current=next;setUnconfirmedDraft(null);setDraft(next);setPurchaseOpen(false);setWarrantyOpen(false);setFieldError(null);setError('');setNotice('Datos actuales cargados en la edición.');}).catch(()=>{if(mounted.current){current.current=null;setDraft(null);setReady(false);setRestoreError('No se pudo confirmar el estado de la captura. Vuelve a consultar.');}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});return;}
        saving.current=true;setBusy(true);
        void editorDrafts.discardIfUnchanged(scope,current.current!).then(removed=>{if(mounted.current&&!removed){current.current=null;setDraft(null);setDialog(null);setReady(false);setRestoreError('La captura cambió en otra pantalla. No la descartamos; vuelve a consultar.');return;}if(mounted.current){current.current=null;setUnconfirmedDraft(null);setDraft(null);setDialog(null);setFieldError(null);setError('');setNotice('Edición descartada. El insumo registrado no cambió.');}})
          .catch(e=>{if(mounted.current){setDialog(null);setError(materialEditErrorMessage(e));}}).finally(()=>{saving.current=false;if(mounted.current)setBusy(false);});
      }}>{dialog==='reload'?'Usar datos actuales':'Descartar edición'}</ActionButton></Dialog.Actions>
    </Dialog></Portal>
  </Section>;
}
