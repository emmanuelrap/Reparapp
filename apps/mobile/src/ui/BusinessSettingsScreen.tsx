import {WorkMasthead} from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {AttentionReadState} from './AttentionReadState';
import { Accordion } from './Accordion';
import { CheckItem } from './CheckItem';
import {useCallback,useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {focusAttentionFeedback} from './attention-feedback';
import {DraftEditSession} from '../data/draft-edit-session';
import {rememberSettingsCopy,readSettingsCopy,forgetSettingsCopy,sameSettingsCapture,pinSettingsCopy,discardSettingsCopyAndReadNext} from '../data/settings-volatile-copy';
import {longTextWrap} from './text-wrap';
import {Platform,View} from 'react-native';
import {List,Portal,Text} from 'react-native-paper';
import {Dialog} from './AppDialog';
import { FieldInput, FormFields, RecordRow } from './forms';
import { SectionHeading } from './workspace';
import {useRouteHeading} from './useRouteHeading';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';
import {styles} from './shared';
import {randomUUID} from 'expo-crypto';
import {normalizeSettings,settingsError,settingsReadError,settingsLimits,type BusinessSettings,type SettingsFields} from '../domain/business-settings';
import {ItemError} from '../domain/job-items';
import type {BusinessSettingsService,SettingsDrafts,SettingsScope,SettingsDraft} from '../data/business-settings';
import {ActionButton,DataState} from './components';
import {Page,Section} from './shared';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
const labels:Record<keyof typeof settingsLimits,string>={contact_phone:'Teléfono de contacto',address:'Dirección del negocio',signature:'Firma del mensaje',template_received:'Recepción',template_progress:'Avance',template_blocked:'Detención',template_completed:'Terminación'};
function SettingsRecoveryCopy({draft,reason,onClose,focusReturnId}:{draft:SettingsDraft;reason:'conflict'|'volatile';onClose:()=>void;focusReturnId:string}){
 return <><Text variant="titleMedium">Tu captura sin guardar</Text><Text>{reason==='volatile'?'No se confirmó su conservación local y no se aplicó al formulario. Esta copia está solo en memoria y puede perderse al cerrar o reiniciar la app; puedes seleccionar y copiar los datos.':'Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir.'}</Text>{draft.pending?<Text>Esta copia incluye un intento cuyo resultado podría no estar confirmado. Consulta los ajustes antes de continuar; descartar la copia no cancela un guardado que ya se haya enviado.</Text>:null}<Text selectable style={longTextWrap}>{Object.entries(labels).map(([k,label])=>`${label}: ${draft.fields[k as keyof typeof labels]||'Sin registrar'}`).concat(`Incluir resumen de cargos: ${draft.fields.include_summary_default?'Sí':'No'}`).join('\n')}</Text><DiscardUnsavedCopyButton onDiscard={onClose} focusReturnId={focusReturnId}/></>;
}
type BusinessSettingsScreenProps={service:BusinessSettingsService;drafts:SettingsDrafts;scope:SettingsScope;owner:boolean;children?:ReactNode};
export function BusinessSettingsScreen(props:BusinessSettingsScreenProps){return <BusinessSettingsContent key={JSON.stringify([props.scope.actorId,props.scope.businessId])} {...props}/>;}
function BusinessSettingsContent({service,drafts,scope,owner,children}:BusinessSettingsScreenProps){
 const load=useCallback((signal:AbortSignal)=>service.read(scope,signal),[service,scope.actorId,scope.businessId]);const r=useRemoteResource(load,false,settingsReadError);useRefreshOnFocus(r.retry);const [editing,setEditing]=useState(false),[savedNotice,setSavedNotice]=useState(false);
 const [offlineCopy,setOfflineCopy]=useState<SettingsDraft|null>(null);
 useUnsavedCopyUnloadGuard(owner&&!!offlineCopy);
 useEffect(()=>{if(!owner||(editing&&r.data)){setOfflineCopy(null);return;}const held=readSettingsCopy(drafts,scope);if(held)pinSettingsCopy(drafts,scope,held);setOfflineCopy(held);},[owner,editing,r.error,r.data,drafts,scope.actorId,scope.businessId]);
 const headingId=useRouteHeading(),editorHeadingId=useId(),previousEditing=useRef(editing);
 useEffect(()=>{if(previousEditing.current!==editing&&Platform.OS==='web')document.getElementById(editing?editorHeadingId:headingId)?.focus();previousEditing.current=editing;},[editing,headingId,editorHeadingId]);
 return <Page><WorkMasthead label="ADMINISTRACIÓN"><SectionHeading headingId={headingId} title="Ajustes del negocio" subtitle={owner?'Contacto, firma y mensajes compartidos.':'Consulta el contacto, firma y plantillas del negocio.'} prominent /></WorkMasthead>{savedNotice?<Text accessibilityLiveRegion="polite">Ajustes guardados.</Text>:null}{children}<AttentionReadState headingId={headingId} loading={r.loading} error={r.error} onRetry={r.retry}/>{owner&&(!editing||!r.data)&&offlineCopy?<Section title="Copia disponible"><SettingsRecoveryCopy draft={offlineCopy} reason="volatile" focusReturnId={headingId} onClose={()=>setOfflineCopy(discardSettingsCopyAndReadNext(drafts,scope,offlineCopy))}/></Section>:null}
 {r.data?<><Section title="Negocio" tone="summary"><Text variant="titleLarge" style={longTextWrap}>{r.data.name}</Text><Text variant="bodySmall">Moneda: {r.data.currency} · Zona horaria: {r.data.timezone}</Text></Section>
 {editing&&owner?<SettingsEditor headingId={editorHeadingId} focusReturnId={headingId} entry={r.data} scope={scope} service={service} drafts={drafts} onSaved={saved=>{setSavedNotice(saved);setEditing(false);r.retry();}} onClose={()=>{setEditing(false);r.retry();}}/>:<>
 <Section title="Contacto y firma">{(['contact_phone','address','signature'] as const).map(k=><Text variant="bodyLarge" key={k}>{labels[k]}: {r.data!.fields[k]??(k==='signature'?'Nombre del negocio':'Sin registrar')}</Text>)}</Section>
 <Section title="Mensajes"><Text variant="bodySmall">Resumen de cargos por defecto: {r.data.fields.include_summary_default?'Incluido':'No incluido'}</Text><Accordion title="Plantillas compartidas" titleNumberOfLines={0}>{(['template_received','template_progress','template_blocked','template_completed'] as const).map(k=><RecordRow key={k} title={labels[k]}><Text variant="bodyLarge" selectable>{r.data!.fields[k]??'Plantilla inicial de la app'}</Text></RecordRow>)}</Accordion></Section>
 {owner?<ActionButton icon="pencil" mode="contained" disabled={r.loading} onPress={()=>{setSavedNotice(false);setOfflineCopy(null);setEditing(true);}}>Editar ajustes</ActionButton>:<Text>Solo el propietario puede modificar estos ajustes.</Text>}
 </>}</>:null}</Page>;
}
function SettingsEditor({entry,scope,service,drafts,onSaved,onClose,headingId,focusReturnId}:{entry:BusinessSettings;scope:SettingsScope;service:BusinessSettingsService;drafts:SettingsDrafts;onSaved:(saved:boolean)=>void;onClose:()=>void;headingId:string;focusReturnId:string}){
 const editorDrafts=useMemo(()=>new DraftEditSession(drafts),[drafts]);const copyScope=JSON.stringify([scope.actorId,scope.businessId]);
 const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:SettingsDraft;reason:'conflict'|'volatile'}|null>(null);
 const copyActive=conflictCopy?.scope===copyScope;
 const [unconfirmedCapture,setUnconfirmedCapture]=useState(false);
 useUnsavedCopyUnloadGuard(copyActive||unconfirmedCapture);
 const [draft,setDraft]=useState<SettingsDraft|null>(null),[ready,setReady]=useState(false),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[draftError,setDraftError]=useState(''),[field,setField]=useState('');const lock=useRef(false),alive=useRef(true),latest=useRef<SettingsDraft|null>(null);latest.current=draft;
 const [versionConflict,setVersionConflict]=useState(false);
 const staleDraft=!!draft&&!draft.pending&&(versionConflict||draft.expectedVersion!==entry.version);
 const [templatesOpen,setTemplatesOpen]=useState(false),[discardOpen,setDiscardOpen]=useState(false),[recovered,setRecovered]=useState(false);
 const errorId=useId(),saveOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false),handledSave=useRef(0),[saveSettled,setSaveSettled]=useState(0),[saveActive,setSaveActive]=useState(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;saveOrigin.current=undefined;};},[]));
 useEffect(()=>{if(saveSettled===handledSave.current)return;handledSave.current=saveSettled;const origin=saveOrigin.current;saveOrigin.current=undefined;if(Platform.OS==='web'&&routeActive.current&&origin!==undefined&&error)focusAttentionFeedback(document.getElementById(errorId),origin,document);},[saveSettled,error,errorId]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let active=true;setReady(false);const showHeld=(persisted:SettingsDraft|null|undefined)=>{let held=readSettingsCopy(drafts,scope);while(held&&persisted!==undefined&&sameSettingsCapture(held,persisted)){forgetSettingsCopy(drafts,scope,held);held=readSettingsCopy(drafts,scope);}if(held){pinSettingsCopy(drafts,scope,held);setConflictCopy({scope:copyScope,draft:held,reason:'volatile'});}};void editorDrafts.initialize(scope).then(d=>{if(active){showHeld(d);setRecovered(!!d);setDraft(d??{expectedVersion:entry.version,fields:entry.fields,pending:null});setReady(true);setError('');}}).catch(e=>{if(active){showHeld(undefined);setError(settingsError(e));}});return()=>{active=false;};},[scope.actorId,scope.businessId,editorDrafts,entry.version,attempt]);
 const conflict=()=>{if(latest.current){const captured=latest.current;rememberSettingsCopy(drafts,scope,captured);pinSettingsCopy(drafts,scope,captured);setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured,reason:'conflict'});}setDiscardOpen(false);setDraftError('');setReady(false);setError('La captura cambió en otra pantalla. Tu edición no se guardó; vuelve a consultar.');};
 const change=(patch:Partial<SettingsFields>)=>{if(copyActive||!ready||!draft||draft.pending||lock.current)return;const next={...draft,fields:{...draft.fields,...patch}};rememberSettingsCopy(drafts,scope,next);latest.current=next;setUnconfirmedCapture(true);setDraft(next);setField('');void editorDrafts.write(scope,next).then(()=>{forgetSettingsCopy(drafts,scope,next);if(alive.current&&latest.current===next){setUnconfirmedCapture(false);setDraftError('');}}).catch(e=>{if(alive.current&&latest.current===next){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')conflict();else setDraftError(settingsError(e));}});};
 const save=async()=>{
  if(copyActive||!ready||!draft||lock.current)return;lock.current=true;setBusy(true);setError('');setField('');let prepared:string|null=null;
  try{
   const request=draft.pending??normalizeSettings({business_id:scope.businessId,operation_key:randomUUID(),expected_version:draft.expectedVersion,fields:draft.fields});const pending={...draft,pending:request};prepared=request.operation_key;latest.current=pending;if(alive.current){setUnconfirmedCapture(true);setDraft(pending);}await editorDrafts.write(scope,pending);if(alive.current){if(latest.current===pending)setUnconfirmedCapture(false);setDraftError('');}
   await service.write(scope,request);let cleared=false;try{cleared=await editorDrafts.clear(scope,request.operation_key);}catch{/* The settings are confirmed; reconcile local state before leaving. */}if(!cleared){if(alive.current)setReady(false);let empty=false;try{empty=await drafts.read(scope)===null;}catch{/* An unreadable capture must remain unresolved. */}if(!empty){if(alive.current)setError('Los ajustes se guardaron, pero no se pudo confirmar el estado de la captura local. Vuelve a consultar.');return;}}if(alive.current)onSaved(true);
  }catch(e){
   if(alive.current&&e instanceof ItemError&&e.code==='VERSION_CONFLICT')setVersionConflict(true);
   if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){if(alive.current)conflict();return;}
   if(e instanceof ItemError&&['VALIDATION_ERROR','VERSION_CONFLICT'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&draft.pending)&&prepared){try{const next=await editorDrafts.releasePending(scope,prepared);if(!next){if(alive.current)conflict();return;}if(alive.current){latest.current=next;setDraft(next);}}catch{if(alive.current)setError(settingsError(new ItemError('STORAGE_ERROR')));return;}}
   if(alive.current){if(e instanceof ItemError&&e.code==='ACCESS_DENIED'&&draft.pending)setError('No se confirmó el intento anterior. Vuelve a la cuenta original y revisa tu acceso antes de reintentarlo.');else if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&draft.pending)setError('No se pudo confirmar el intento anterior. Conserva la captura y contacta a soporte antes de modificar los ajustes.');else if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&e.field&&Object.hasOwn(settingsLimits,e.field)){setField(e.field);if(e.field.startsWith('template_'))setTemplatesOpen(true);}else setError(settingsError(e));}
  }finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 const saveWithFocus=()=>{if(copyActive||staleDraft||!ready||!draft||lock.current)return;if(Platform.OS==='web')saveOrigin.current=document.activeElement;setSaveActive(true);void save().finally(()=>{if(alive.current){setSaveActive(false);setSaveSettled(n=>n+1);}});};
 const input=(key:keyof typeof settingsLimits)=><FieldInput key={key} label={labels[key]} value={draft?.fields[key]??''} maxLength={settingsLimits[key]} multiline={key!=='contact_phone'&&key!=='signature'} keyboardType={key==='contact_phone'?'phone-pad':'default'} editable={!copyActive&&!busy&&!draft?.pending} message={field===key?key.startsWith('template_')?'Revisa la longitud y usa solo variables cliente, vehiculo o taller entre llaves.':`Usa hasta ${settingsLimits[key]} caracteres.`:undefined} onChangeText={v=>change({[key]:v})}/>;
 const closeWithDraft=async()=>{if(copyActive){onClose();return;}const snapshot=latest.current;if(!ready||lock.current||!snapshot)return;lock.current=true;setBusy(true);setError('');
  try{await editorDrafts.write(scope,snapshot);forgetSettingsCopy(drafts,scope,snapshot);if(alive.current)onClose();}catch(e){if(alive.current){if(e instanceof ItemError&&e.code==='OPERATION_PENDING')conflict();else setError(settingsError(e));}}
  finally{lock.current=false;if(alive.current)setBusy(false);}};
 const discard=async()=>{if(copyActive||!ready||lock.current||!draft||draft.pending)return;lock.current=true;setBusy(true);setError('');
  try{const removed=await editorDrafts.discardIfUnchanged(scope,draft);if(!removed){if(alive.current)conflict();return;}if(alive.current){setDiscardOpen(false);onSaved(false);}}
  catch(e){if(alive.current){setDiscardOpen(false);setError(settingsError(e));}}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 return <Section headingId={headingId} title="Editar ajustes"><View nativeID={errorId} accessibilityLabel={error||draftError||undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={!ready&&!error} error={error||draftError} onRetry={!ready?()=>setAttempt(n=>n+1):undefined}/></View>
 {conflictCopy?.scope===copyScope?<><SettingsRecoveryCopy draft={conflictCopy.draft} reason={conflictCopy.reason} focusReturnId={headingId} onClose={()=>{const next=discardSettingsCopyAndReadNext(drafts,scope,conflictCopy.draft);setConflictCopy(next?{scope:copyScope,draft:next,reason:'volatile'}:null);}}/><Text>Para continuar editando, descarta la copia cuando ya no la necesites.</Text></>:null}
 {!ready&&error?<ActionButton onPress={onClose}>Salir de edición</ActionButton>:null}
 {ready&&draft?<><Text>{draft.pending?(saveActive?'Guardando ajustes…':'Hay un guardado pendiente: reintenta sin cambiar datos.'):recovered?'Borrador recuperado de este dispositivo. Tu edición aún no se ha aplicado al negocio.':'Los cambios aún no se han guardado en el negocio.'}</Text>{staleDraft&&error!==settingsError(new ItemError('VERSION_CONFLICT'))?<Text>Este borrador parte de una versión anterior. Para aplicar cambios, copia lo que necesites y descártalo desde otras opciones; después vuelve a editar los ajustes actuales.</Text>:null}{draft.pending?<PendingTabWarning/>:null}
 <FormFields>{input('contact_phone')}{input('signature')}</FormFields>{input('address')}
 <Accordion title="Editar plantillas" titleNumberOfLines={0} expanded={templatesOpen} onPress={()=>setTemplatesOpen(v=>!v)}><View style={styles.gap}><Text>Variables: {'{cliente}'}, {'{vehiculo}'} y {'{taller}'}. Vacío usa la plantilla inicial. Firma y contacto se agregan al final.</Text>{(['template_received','template_progress','template_blocked','template_completed'] as const).map(input)}</View></Accordion>
 <CheckItem label="Incluir resumen de cargos por defecto en mensajes nuevos" status={draft.fields.include_summary_default?'checked':'unchecked'} disabled={copyActive||busy||!!draft.pending} onPress={()=>change({include_summary_default:!draft.fields.include_summary_default})}/>
 <Text>No modifica mensajes ya redactados ni datos históricos de trabajos.</Text>
 <ActionButton mode="contained" loading={busy} disabled={copyActive||staleDraft} onPress={saveWithFocus}>{saveActive?'Guardando ajustes…':draft.pending?'Reintentar guardado':'Guardar ajustes'}</ActionButton>
 <ActionButton disabled={busy} onPress={()=>void closeWithDraft()}>Volver y conservar borrador</ActionButton>
 {!draft.pending?<Accordion title="Otras opciones de edición" titleNumberOfLines={0}><ActionButton disabled={copyActive||busy} onPress={()=>setDiscardOpen(true)}>Descartar captura</ActionButton></Accordion>:null}</>:null}
 <Portal><Dialog visible={discardOpen} focusReturnId={focusReturnId} dismissable={!busy} onDismiss={()=>setDiscardOpen(false)}>
  <Dialog.Title>Descartar edición de ajustes</Dialog.Title><Dialog.Content><Text variant="titleSmall">{entry.name}</Text><Text>Se borrará solo esta captura local. El contacto, firma y plantillas guardados no cambian.</Text></Dialog.Content>
  <Dialog.Actions><ActionButton disabled={busy} onPress={()=>setDiscardOpen(false)}>Conservar edición</ActionButton><ActionButton loading={busy} disabled={busy} onPress={()=>void discard()}>Descartar edición</ActionButton></Dialog.Actions>
 </Dialog></Portal></Section>;
}
