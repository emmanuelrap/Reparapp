import {PendingTabWarning} from './PendingTabWarning';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import { Accordion } from './Accordion';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';
import { useEffect,useId,useMemo,useState,useRef } from 'react';
import {useNavigation,usePreventRemove,type NavigationAction} from '@react-navigation/native';
import {View} from 'react-native';
import {List,Portal,Text} from 'react-native-paper';
import {Dialog} from './AppDialog';
import { FieldInput, FormFields } from './forms';
import { randomUUID } from 'expo-crypto';
import { normalizeRecordRequest,recordError,recordFieldLimits,recordKeys,type RecordFields } from '../domain/customer-records';
import { ItemError } from '../domain/job-items';
import type {Customer,Vehicle} from '../domain/types';
import type {CustomerRecords} from '../data/customer-records';
import {RecordDraftSession,type RecordDrafts,type RecordDraft,type RecordScope} from '../data/record-drafts';
import {longTextWrap} from './text-wrap';
import {ActionButton,DataState} from './components';
import {Section,styles} from './shared';
import {OptionalNote} from './OptionalNote';
import {assetLabel} from '../domain/repair-sectors';
export function RecordEditor({entry,scope,service,drafts,onSaved,onClose,headingId}:{entry:Customer|Vehicle;scope:RecordScope;service:CustomerRecords;drafts:RecordDrafts;onSaved:()=>void;onClose:()=>void;headingId?:string}){
  const localHeadingId=useId(),copyFocusId=headingId??localHeadingId;
  const editorDrafts=useMemo(()=>new RecordDraftSession(drafts),[drafts]);
  const copyScope=JSON.stringify([scope.actorId,scope.businessId,scope.kind,scope.recordId]);
  const [conflictCopy,setConflictCopy]=useState<{scope:string;fields:RecordFields}|null>(null);
  const copyActive=conflictCopy?.scope===copyScope;
  const [unconfirmedEdit,setUnconfirmedEdit]=useState(false),[closeWhenSaved,setCloseWhenSaved]=useState(false);
  const navigation=useNavigation(),[exitAction,setExitAction]=useState<NavigationAction|null>(null);
  useUnsavedCopyUnloadGuard(copyActive||unconfirmedEdit);
  usePreventRemove(copyActive||unconfirmedEdit,({data})=>{setExitAction(data.action);setExitCopyOpen(true);});
  const conflictCopyRef=useRef(conflictCopy);conflictCopyRef.current=conflictCopy;
  const [confirmedCopy,setConfirmedCopy]=useState(false);
  const [confirmedOperation,setConfirmedOperation]=useState('');
  const [draft,setDraft]=useState<RecordDraft|null>(null),[error,setError]=useState(''),[draftError,setDraftError]=useState(''),[fieldError,setFieldError]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[attempt,setAttempt]=useState(0);
  const lock=useRef(false),alive=useRef(true),latest=useRef<RecordDraft|null>(null),latestScope=useRef(copyScope),confirmedAwaitingRecovery=useRef(false);
  latest.current=draft;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{if(closeWhenSaved&&!unconfirmedEdit){setCloseWhenSaved(false);onClose();}},[closeWhenSaved,unconfirmedEdit,onClose]);
  const [detailsOpen,setDetailsOpen]=useState(false),[discardOpen,setDiscardOpen]=useState(false),[exitCopyOpen,setExitCopyOpen]=useState(false),[recovered,setRecovered]=useState(false);
  useEffect(()=>{if(fieldError&&fieldError!=='name'&&fieldError!=='description'&&fieldError!=='internal_note')setDetailsOpen(true);},[fieldError]);
  useEffect(()=>{let live=true;const unconfirmed=unconfirmedEdit&&latestScope.current===copyScope?latest.current:null;const preserve=(stored:RecordDraft|null|undefined)=>{if(!unconfirmed)return false;if(stored!==undefined&&JSON.stringify(stored)===JSON.stringify(unconfirmed)){setUnconfirmedEdit(false);return false;}setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields:unconfirmed.fields});setUnconfirmedEdit(false);return true;};setReady(false);setError('');void editorDrafts.initialize(scope).then(d=>{if(!live)return;const preserved=preserve(d);if(confirmedAwaitingRecovery.current){confirmedAwaitingRecovery.current=false;if(!d){if(preserved||conflictCopyRef.current?.scope===copyScope){setDraft(null);setConfirmedCopy(true);setError('La ficha se guardó.');setExitCopyOpen(true);}else onClose();return;}}setRecovered(!!d);const source=entry as unknown as Record<string,unknown>;latestScope.current=copyScope;setDraft(d??{version:1,expectedVersion:entry.version,fields:Object.fromEntries(recordKeys.map(k=>[k,typeof source[k]==='string'?source[k]:''])) as RecordFields,...('asset_kind' in entry?{fields:{...Object.fromEntries(recordKeys.map(k=>[k,typeof source[k]==='string'?source[k]:''])),serial_number:source.serial_number??''} as RecordFields}:{}),pending:null});setReady(true);}).catch(e=>{if(live){preserve(undefined);setError(recordError(e));}});return()=>{live=false;};},[editorDrafts,scope,entry,attempt]);
  const change=(key:keyof RecordFields,value:string)=>{if(copyActive||!draft||draft.pending||lock.current)return;const next={...draft,fields:{...draft.fields,[key]:value}};latest.current=next;setUnconfirmedEdit(true);setDraft(next);setFieldError('');void editorDrafts.write(scope,next).then(()=>{if(alive.current&&latest.current===next){setUnconfirmedEdit(false);setDraftError('');}}).catch(e=>{if(alive.current&&latest.current===next){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(latest.current){const fields=latest.current.fields;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields});}setUnconfirmedEdit(false);setReady(false);setError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}else setDraftError(recordError(e));}});};
  const save=async()=>{if(copyActive||!draft||lock.current)return;lock.current=true;setBusy(true);setError('');setFieldError('');let frozen:RecordDraft|null=null;try{
    const keys=scope.kind==='customer'?['name','phone','address','internal_note']:['description','brand','model','plate','internal_note',...(draft.fields.serial_number!==undefined?['serial_number']:[])];
    const request=draft.pending??normalizeRecordRequest({business_id:scope.businessId,operation_key:randomUUID(),kind:scope.kind,record_id:scope.recordId,expected_version:draft.expectedVersion,fields:Object.fromEntries(keys.map(k=>[k,draft.fields[k as keyof RecordFields]??'']))});
    const pending={...draft,pending:request};frozen=pending;latest.current=pending;if(alive.current)setDraft(pending);await editorDrafts.write(scope,pending);if(alive.current&&latest.current===pending){setUnconfirmedEdit(false);setDraftError('');}
    await service.write(scope.actorId,request);let cleared=false;try{cleared=await editorDrafts.clear(scope,request.operation_key);}catch{/* The record is confirmed; reread local state before further edits. */}if(cleared===false){if(alive.current){confirmedAwaitingRecovery.current=true;setConfirmedOperation(request.operation_key);setReady(false);setError('La ficha se confirmó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');onSaved();}return;}onSaved();if(alive.current&&conflictCopyRef.current?.scope===copyScope){setDraft(null);setReady(false);setConfirmedCopy(true);setError('La ficha se guardó.');setExitCopyOpen(true);}else onClose();
  }catch(e){
    if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(latest.current){const fields=latest.current.fields;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields});}setUnconfirmedEdit(false);setReady(false);setError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');return;}
    if(e instanceof ItemError&&['VERSION_CONFLICT','REFERENCE_UNAVAILABLE','VALIDATION_ERROR'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&draft.pending)&&frozen?.pending){
      try{const next=await editorDrafts.releasePending(scope,frozen.pending.operation_key);if(!alive.current)return;if(!next){setReady(false);setError('El borrador cambió. Vuelve a consultar antes de editar.');return;}setDraft(next);if(e.code==='VERSION_CONFLICT')onSaved();}
      catch{if(alive.current){setReady(false);setError('No se pudo confirmar el borrador. Vuelve a consultar.');}return;}
    }
    if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&draft.pending)setError('No se pudo confirmar el intento anterior. Conserva el borrador y contacta a soporte antes de modificar la ficha.');else if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&e.field&&(e.field==='internal_note'||Object.hasOwn(labels,e.field))){setFieldError(e.field);setError('');}else setError(recordError(e));
  }finally{setBusy(false);lock.current=false;}};
  const labels:Partial<Record<keyof RecordFields,string>>=scope.kind==='customer'?{name:'Nombre *',phone:'Teléfono',address:'Domicilio'}:{description:'Identificación *',brand:'Marca',model:'Modelo',...(('asset_kind' in entry?entry.asset_kind:'vehicle')==='vehicle'?{plate:'Placa'}:{}),...(draft?.fields.serial_number!==undefined?{serial_number:'Número de serie / identificador'}:{})};
  const limits=recordFieldLimits(scope.kind,draft?.fields.serial_number!==undefined);
  const identityKey=scope.kind==='customer'?'name':'description';
  const field=(key:keyof RecordFields)=><FieldInput key={key} label={labels[key]} value={draft?.fields[key]??''} maxLength={limits[key]}
    onChangeText={v=>change(key,v)} editable={!copyActive&&!busy&&!draft?.pending}
    message={fieldError===key?`${key===identityKey?'Escribe este dato. ':''}Admite hasta ${limits[key]} caracteres.`:undefined}
    keyboardType={key==='phone'?'phone-pad':'default'} autoComplete={key==='phone'?'tel':key==='name'?'name':key==='address'?'street-address':undefined}
    multiline={key==='address'} numberOfLines={key==='address'?4:undefined} autoCapitalize={key==='plate'?'characters':'sentences'}/>;
  const closeWithDraft=async()=>{if(copyActive){setExitCopyOpen(true);return;}const snapshot=latest.current;if(lock.current||!snapshot)return;lock.current=true;setBusy(true);setError('');
    try{await editorDrafts.write(scope,snapshot);if(alive.current&&latest.current===snapshot){setUnconfirmedEdit(false);if(conflictCopy?.scope===copyScope)setExitCopyOpen(true);else setCloseWhenSaved(true);}}catch(e){if(alive.current){if(e&&typeof e==='object'&&'code' in e&&e.code==='OPERATION_PENDING'){if(latest.current){const fields=latest.current.fields;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,fields});}setUnconfirmedEdit(false);setReady(false);setError('El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.');}else setError(recordError(e));}}
    finally{lock.current=false;if(alive.current)setBusy(false);}};
  const discard=async()=>{if(copyActive||lock.current||!draft||draft.pending)return;lock.current=true;setBusy(true);setError('');
    try{const removed=await editorDrafts.discardIfUnchanged(scope,draft);setDiscardOpen(false);if(!removed){setReady(false);setError('El borrador cambió en otra pantalla. No lo descartamos; vuelve a consultar.');return;}onClose();}catch(e){setError(recordError(e));setDiscardOpen(false);}
    finally{lock.current=false;setBusy(false);}};
  return <Section headingId={copyFocusId} title={scope.kind==='customer'?'Editar cliente':'Editar '+assetLabel(entry as Vehicle)}>
    <DataState error={!conflictCopy&&error==='El borrador cambió en otra pantalla. Tu edición no se guardó; copia lo que necesites antes de salir.'?'El borrador cambió en otra pantalla. Vuelve a consultar antes de continuar.':error||draftError} loading={!ready&&!error} onRetry={!ready&&!confirmedCopy?()=>setAttempt(v=>v+1):undefined}/>
    {conflictCopy?.scope===copyScope?<View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{(scope.kind==='customer'?[['Nombre',conflictCopy.fields.name],['Teléfono',conflictCopy.fields.phone],['Domicilio',conflictCopy.fields.address],['Nota interna',conflictCopy.fields.internal_note]]:[['Identificación',conflictCopy.fields.description],['Marca',conflictCopy.fields.brand],['Modelo',conflictCopy.fields.model],['Placa',conflictCopy.fields.plate],['Serie',conflictCopy.fields.serial_number],['Nota interna',conflictCopy.fields.internal_note]]).filter(([,v])=>!!v).map(([k,v])=>k+': '+v).join('\n')}</Text><DiscardUnsavedCopyButton onDiscard={()=>setConflictCopy(null)} focusReturnId={copyFocusId}/></View>:null}
    {!ready&&error?<ActionButton onPress={()=>copyActive||unconfirmedEdit?setExitCopyOpen(true):onClose()}>Salir de edición</ActionButton>:null}
    {draft&&ready?<>
      <Text variant="titleSmall">{'name' in entry?entry.name:entry.description}</Text>
      <Text>{draft.pending?(confirmedOperation===draft.pending.operation_key?'La ficha ya se confirmó. Reintenta los mismos datos para completar la recuperación local.':'Hay un guardado pendiente. Reintenta sin cambiar los datos.'):recovered?'Borrador local recuperada. Tus cambios aún no se han guardado en la ficha.':'Los cambios aún no se han guardado en la ficha.'}</Text>{draft.pending?<PendingTabWarning/>:null}
      {draft.expectedVersion!==entry.version&&!draft.pending?<Text>La ficha cambió desde este borrador. No guardes sin revisar los datos actuales.</Text>:null}
      {field(identityKey)}
      <Accordion title={scope.kind==='customer'?'Teléfono y domicilio (opcionales)':'Marca, modelo e identificación (opcionales)'} titleNumberOfLines={0}
        expanded={detailsOpen} onPress={()=>setDetailsOpen(v=>!v)}>
        <View style={styles.gap}>{scope.kind==='customer'?<>{field('phone')}{field('address')}</>:
          <FormFields>{(Object.keys(labels) as (keyof RecordFields)[]).filter(key=>key!==identityKey).map(field)}</FormFields>}</View>
      </Accordion>
      <OptionalNote label="Nota interna" value={draft.fields.internal_note} onChange={v=>change('internal_note',v)} disabled={copyActive||busy||!!draft.pending} maxLength={4000} error={fieldError==='internal_note'} errorMessage={fieldError==='internal_note'?'La nota admite hasta 4,000 caracteres.':undefined}/>
      <ActionButton mode="contained" loading={busy} disabled={copyActive} onPress={()=>void save()}>{draft.pending?'Reintentar guardado':'Guardar cambios'}</ActionButton>
      <ActionButton disabled={busy} onPress={()=>void closeWithDraft()}>Volver y conservar borrador</ActionButton>
      {!draft.pending?<Accordion title="Otras opciones de edición" titleNumberOfLines={0}><View style={styles.gap}>
        <ActionButton disabled={copyActive||busy} onPress={()=>setDiscardOpen(true)}>Descartar borrador</ActionButton>
      </View></Accordion>:null}
    </>:null}
    <Portal><Dialog visible={discardOpen} focusReturnId={headingId} dismissable={!busy} onDismiss={()=>setDiscardOpen(false)}>
      <Dialog.Title>Descartar edición de ficha</Dialog.Title>
      <Dialog.Content><Text variant="titleSmall">{'name' in entry?entry.name:entry.description}</Text><Text>Se borrará solo este borrador. La ficha registrada no cambia.</Text></Dialog.Content>
      <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDiscardOpen(false)}>Conservar edición</ActionButton>
        <ActionButton disabled={busy} loading={busy} onPress={()=>void discard()}>Descartar edición</ActionButton></Dialog.Actions>
    </Dialog><Dialog visible={exitCopyOpen} focusReturnId={copyFocusId} onDismiss={()=>{setExitCopyOpen(false);setExitAction(null);}}>
      <Dialog.Title>Salir sin guardar la copia</Dialog.Title>
      <Dialog.Content><Text>La copia solo está en esta pantalla y se perderá al salir. Puedes conservarla para copiar sus datos. La ficha guardada no cambia.</Text></Dialog.Content>
      <Dialog.Actions><ActionButton onPress={()=>{setExitCopyOpen(false);setExitAction(null);}}>Conservar copia</ActionButton><ActionButton onPress={()=>{const action=exitAction;setExitAction(null);if(action)navigation.dispatch(action);else onClose();}}>Salir y perder copia</ActionButton></Dialog.Actions>
    </Dialog></Portal>
  </Section>;
}
