import {WorkMasthead,WorkReveal} from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import { Accordion } from './Accordion';
import { CheckItem } from './CheckItem';
import { SelectionButton } from './SelectionButton';
import { Dialog } from './AppDialog';
import {CompletionNoticePanel} from './CompletionNoticePanel';
import type {CompletionNoticeService} from '../data/completion-notice';
import {AttachmentSharePanel} from './AttachmentSharePanel';
import {MessageHistoryPanel,messageOutcomeLabels} from './MessageHistoryPanel';
import type {MessageHistoryService} from '../data/message-history';
import {MessageDispatchController,MessageDispatchStore,subscribeMessageDispatch,type MessageDispatch} from '../data/message-dispatch';
import {acquireMessageAuthority,type MessageAuthorityLocks} from '../data/message-authority';
import {bindMessagePageLifecycle} from './message-page-lifecycle';
import {messageHistoryError,type MessageChannel} from '../domain/message-history';
import {randomUUID} from 'expo-crypto';
import type {JobMediaService} from '../data/job-media';
import {createShareRuntime} from '../data/share-runtime';
import type {ShareFile} from '../domain/share-files';
import type {MessageArtifact} from '../data/customer-message';
import type {BusinessSettingsService} from '../data/business-settings';
import {settingsError} from '../domain/business-settings';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useNavigation,usePreventRemove,type NavigationAction} from '@react-navigation/native';
import {Linking,Platform,Share,View} from 'react-native';
import {longTextWrap} from './text-wrap';
import {  List, Portal, Text } from 'react-native-paper';
import {messageTemplates,templateMessage,whatsappUrl,type MessageTemplate} from '../domain/customer-message';
import {ItemError} from '../domain/job-items';
import {MessageDraftSession,readCustomerSummary,type MessageDraft,type MessageScope} from '../data/customer-message';
import type {WorkshopReader} from '../data/workshop-read';
import {createReceptionStorage} from '../data/reception-storage';
import {ActionButton,DataState} from './components';
import {Page,Section,styles} from './shared';
import {FieldInput} from './forms';
import {FormStep,SectionHeading} from './workspace';
import {InfoHint,StateLabel} from './secondary-feedback';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';

function messageError(e:unknown){return e instanceof ItemError&&e.code==='SUMMARY_CHANGED'?'El trabajo cambió mientras se preparaba el resumen. Actualiza antes de compartir.':'No se pudo preparar el resumen. Conserva tu mensaje e intenta actualizar.';}
export function CustomerMessageScreen({noticeService,historyService,mediaService,settingsService,reader,scope,workshop,timezone}:{noticeService:CompletionNoticeService;historyService:MessageHistoryService;mediaService:JobMediaService;settingsService:BusinessSettingsService;reader:WorkshopReader;scope:MessageScope;workshop:string;timezone:string}){
 const settingsLoad=useCallback((signal:AbortSignal)=>settingsService.read(scope,signal),[settingsService,scope.actorId,scope.businessId]);
 const settings=useRemoteResource(settingsLoad,false,settingsError);useRefreshOnFocus(settings.retry);
 const fileRuntime=useRef(createShareRuntime()).current;
 const drafts=useRef(new MessageDraftSession(createReceptionStorage())).current;
 const infoLoad=useCallback((signal:AbortSignal)=>reader.detail(scope.actorId,scope.businessId,scope.jobId,signal),[reader,scope.actorId,scope.businessId,scope.jobId]);
 const info=useRemoteResource(infoLoad,false);useRefreshOnFocus(info.retry);
 const [draft,setDraft]=useState<MessageDraft|null>(null),[hydrate,setHydrate]=useState(0),[hydrated,setHydrated]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[saving,setSaving]=useState(false),[confirm,setConfirm]=useState<MessageTemplate|null>(null);
 const [filePreparing,setFilePreparing]=useState(false),[draftConflict,setDraftConflict]=useState(false),[localResultConflict,setLocalResultConflict]=useState(false),[intentMissing,setIntentMissing]=useState(false);
 const [noticeBusy,setNoticeBusy]=useState(true);
 const dispatch=useMemo(()=>new MessageDispatchController(new MessageDispatchStore(createReceptionStorage(8192)),historyService,scope,Platform.OS==='web'?()=>{
  const locks=(globalThis as typeof globalThis&{navigator?:{locks?:MessageAuthorityLocks}}).navigator?.locks;
  if(!locks)throw new ItemError(globalThis.isSecureContext===false?'AUTHORITY_INSECURE':'AUTHORITY_UNAVAILABLE');
  return acquireMessageAuthority(locks,`message-dispatch:${scope.actorId}:${scope.businessId}:${scope.jobId}`);
 }:null),[historyService,scope.actorId,scope.businessId,scope.jobId]);
 const activeDispatch=useRef(dispatch);activeDispatch.current=dispatch;
 const scopeKey=JSON.stringify([scope.actorId,scope.businessId,scope.jobId]);
 const activeScope=useRef(scopeKey);activeScope.current=scopeKey;
 const [hydratedScope,setHydratedScope]=useState<string|null>(null);
 const scopeHydrated=hydrated&&hydratedScope===scopeKey;
 const [journal,setJournal]=useState<MessageDispatch|null>(null),[dispatchReady,setDispatchReady]=useState(false),[dispatchError,setDispatchError]=useState(''),[restoreDispatch,setRestoreDispatch]=useState(0),[historyRevision,setHistoryRevision]=useState(0);
 const deferredDispatchRestore=useRef<MessageDispatchController|null>(null);
 const restoreInFlight=useRef<{dispatch:MessageDispatchController;promise:Promise<MessageDispatch|null>}|null>(null);
 const frozen=!!journal&&(journal.phase!=='observed'||!journal.synced);
 const blocked=saving||filePreparing||!dispatchReady||frozen||noticeBusy||draftConflict;
 const lock=useRef(false),alive=useRef(true),initialized=useRef(false);
 const navigation=useNavigation(),[exitAction,setExitAction]=useState<NavigationAction|null>(null);
 const [showLast,setShowLast]=useState(false);
 const includeSummary=draft?.includeSummary===true;
 const load=useCallback(async(signal:AbortSignal)=>includeSummary?readCustomerSummary(reader,scope,workshop,signal):null,[reader,scope.actorId,scope.businessId,scope.jobId,workshop,includeSummary]);
 const r=useRemoteResource(load,false,messageError);useRefreshOnFocus(r.retry);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{setFilePreparing(false);setConfirm(null);setExitAction(null);setLocalResultConflict(false);setIntentMissing(false);},[dispatch]);
 useEffect(()=>Platform.OS==='web'?bindMessagePageLifecycle(window,()=>dispatch.invalidate(),()=>{if(!(dispatch.current?.phase==='observed'&&!dispatch.current.synced))setRestoreDispatch(n=>n+1);}):undefined,[dispatch]);
 useEffect(()=>{let active=true,restoring=true,dirty=false;deferredDispatchRestore.current=null;setDispatchReady(false);setDispatchError('');setJournal(null);
  const unsubscribe=subscribeMessageDispatch(scope,origin=>{if(!active||origin===dispatch||dispatch.canOpen||dispatch.current?.phase==='observed'&&!dispatch.current.synced)return;if(lock.current)deferredDispatchRestore.current=dispatch;else if(restoring)dirty=true;else setRestoreDispatch(n=>n+1);});
  const restore=async()=>{const previous=restoreInFlight.current;if(previous?.dispatch===dispatch){try{await previous.promise;}catch{/* The current attempt will read again after the previous one settles. */}if(!active)return;}
   const promise=dispatch.restore();restoreInFlight.current={dispatch,promise};try{const value=await promise;if(active){setJournal(value);setDispatchReady(true);}}catch(e){if(active){if(e instanceof ItemError&&e.code==='OPERATION_PENDING'&&lock.current)deferredDispatchRestore.current=dispatch;setDispatchError('No se pudo recuperar la preparación pendiente. Reintenta sin borrar tu borrador.');}}finally{if(restoreInFlight.current?.promise===promise)restoreInFlight.current=null;restoring=false;if(active&&dirty)setRestoreDispatch(n=>n+1);}};void restore();
  return()=>{active=false;unsubscribe();if(deferredDispatchRestore.current===dispatch)deferredDispatchRestore.current=null;dispatch.invalidate();};},[dispatch,restoreDispatch]);
 useEffect(()=>{let active=true;setHydrated(false);setError('');void drafts.initialize(scope).then(d=>{if(active){initialized.current=false;setDraft(d);setHydratedScope(scopeKey);setHydrated(true);setDraftConflict(false);setError('');}}).catch(()=>{if(active)setError('No se pudo recuperar el borrador. Reintenta sin borrar tu borrador.');});return()=>{active=false;};},[drafts,scope.actorId,scope.businessId,scope.jobId,hydrate]);
 useEffect(()=>{if(scopeHydrated&&!noticeBusy&&!initialized.current&&info.data&&!settings.loading){initialized.current=true;if(!draft)setDraft({phone:info.data.customer.phone??'',text:templateMessage(info.data.job.status==='new'?'received':info.data.job.status==='blocked'?'blocked':info.data.job.status==='completed'?'completed':'progress',info.data.customer.name,info.data.vehicle.description,workshop,settings.data?.fields),template:info.data.job.status==='new'?'received':info.data.job.status==='blocked'?'blocked':info.data.job.status==='completed'?'completed':'progress',includeSummary:settings.data?.fields.include_summary_default??false,lastAttempt:null});}},[scopeHydrated,noticeBusy,info.data,draft,workshop,settings.loading,settings.data]);
 useEffect(()=>{if(!scopeHydrated||!draft||noticeBusy)return;let active=true;void drafts.write(scope,draft).catch(e=>{if(active){if(e instanceof ItemError&&e.code==='CAPTURE_CHANGED')setDraftConflict(true);else setError('No se pudo conservar el borrador. Antes de compartir, reintenta guardar.');}});return()=>{active=false;};},[draft,drafts,scopeHydrated,noticeBusy,scope.actorId,scope.businessId,scope.jobId]);
 usePreventRemove(!!draft,({data})=>{
  if(exitAction)return;
  if(lock.current||saving||filePreparing||noticeBusy){setError('Espera a que termine el proceso antes de salir.');return;}
  if(!draft)return;lock.current=true;setSaving(true);setError('');
  void Promise.resolve().then(()=>drafts.write(scope,draft)).then(()=>{if(alive.current&&activeDispatch.current===dispatch)navigation.dispatch(data.action);}).catch(()=>{if(alive.current&&activeDispatch.current===dispatch)setExitAction(data.action);}).finally(()=>{lock.current=false;if(alive.current)setSaving(false);});
 });
 const edit=(changes:Partial<MessageDraft>)=>{if(blocked||lock.current)return;setDraft(d=>d?{...d,...changes}:d);setField('');setError('');};
 const apply=(template:MessageTemplate)=>{if(info.data)edit({template,text:templateMessage(template,info.data.customer.name,info.data.vehicle.description,workshop,settings.data?.fields)});setConfirm(null);};
 const text=draft?draft.text.trim()+(draft.includeSummary&&r.data?'\n\n'+r.data.text:''):'';
 const run=async(work:()=>Promise<MessageDispatch>,rethrow=false)=>{
  if(lock.current||!dispatchReady)throw new ItemError('OPERATION_PENDING');lock.current=true;setSaving(true);setError('');
  try{await work();if(alive.current&&activeDispatch.current===dispatch){setLocalResultConflict(false);setIntentMissing(false);}}
  catch(e){if(alive.current&&activeDispatch.current===dispatch&&e instanceof ItemError&&e.code==='CAPTURE_CHANGED')setDraftConflict(true);if(alive.current&&activeDispatch.current===dispatch)setIntentMissing(e instanceof ItemError&&['INTENT_MISSING','LOCAL_INTENT_CONFLICT'].includes(e.code));if(alive.current&&activeDispatch.current===dispatch&&e instanceof ItemError&&['LOCAL_RESULT_CONFLICT','LOCAL_RESULT_STORAGE_ERROR'].includes(e.code))setLocalResultConflict(true);if(alive.current&&activeDispatch.current===dispatch)setError(e instanceof ItemError&&e.code==='AUTHORITY_INSECURE'?'Para preparar y compartir mensajes, abre la app con una conexión segura (HTTPS). Antes de cambiar de dirección, copia tu mensaje: el borrador no se traslada automáticamente.':e instanceof ItemError&&e.code==='AUTHORITY_FAILED'?'No se pudo activar la coordinación entre pestañas. Conserva tu mensaje y vuelve a intentarlo; si persiste, copia el texto antes de usar otro navegador.':e instanceof ItemError&&e.code==='AUTHORITY_UNAVAILABLE'?'Este navegador no puede coordinar la preparación entre pestañas. Copia tu mensaje antes de abrir la app en un navegador compatible: el borrador no se traslada automáticamente.':e instanceof ItemError&&e.code==='LOCAL_RESULT_CONFLICT'?'El borrador cambió o no está disponible y no se pudo confirmar el registro del resultado. Conserva esta pantalla y revisa el historial; no vuelvas a compartir hasta aclararlo.':e instanceof ItemError&&e.code==='LOCAL_RESULT_STORAGE_ERROR'?'No se pudo confirmar que se guardara el resultado. Conserva esta pantalla y comprueba qué ocurrió; no vuelvas a compartir.':e instanceof ItemError&&e.code==='LOCAL_CONFIRMED_CONFLICT'?'El resultado sí se registró, pero la copia local cambió o ya no está disponible. Sal y vuelve a entrar al mensaje para revisar el historial.':e instanceof ItemError&&e.code==='LOCAL_INTENT_CONFLICT'?'La preparación guardada cambió o ya no está disponible. La tuya podría existir solo en esta pantalla: consérvala y revisa el historial antes de continuar; no vuelvas a compartir.':e instanceof ItemError&&e.code==='INTENT_MISSING'?'No se encontró la preparación guardada. Conserva esta pantalla y revisa el historial antes de continuar; no vuelvas a compartir.':e instanceof ItemError&&e.code==='OUTCOME_CONFIRMED_LOCAL_ERROR'?'El resultado sí se registró, pero no se pudo confirmar la copia local. Reintenta el registro; no vuelvas a compartir.':e instanceof ItemError&&e.code==='INVALID_DATA'&&dispatch.current?.phase==='observed'&&!dispatch.current.synced?'No se pudo verificar el resultado. Conserva esta pantalla y revisa el historial antes de reintentar; no vuelvas a compartir.':e instanceof ItemError&&e.code==='IDEMPOTENCY_CONFLICT'?'Ya hay un resultado distinto registrado para esta preparación. Consulta el historial y conserva este borrador; no vuelvas a compartir hasta aclararlo.':e instanceof ItemError&&e.code==='OPERATION_PENDING'?(dispatch.current?.phase==='observed'&&dispatch.current.synced?'Esta preparación ya tiene un resultado registrado. Revisa el estado actualizado.':'La preparación cambió o hay otra acción en curso. Si tienes la app en otra pestaña, termina allí. Antes de repetir, revisa el historial y comprueba si ya lo compartiste.'):dispatch.current?.phase==='observed'&&!dispatch.current.synced?'El resultado está pendiente de registrar. Reintenta el registro; no repitas la acción anterior.':messageHistoryError(e));if(rethrow)throw e;}
  finally{lock.current=false;if(alive.current){setSaving(false);if(activeDispatch.current===dispatch){setJournal(dispatch.current);setHistoryRevision(n=>n+1);if(deferredDispatchRestore.current===dispatch){deferredDispatchRestore.current=null;if(!dispatch.canOpen&&!(dispatch.current?.phase==='observed'&&!dispatch.current.synced))setRestoreDispatch(n=>n+1);}}else if(activeScope.current===scopeKey){setRestoreDispatch(n=>n+1);}}}
 };
 const prepare=async(channel:MessageChannel,artifact:MessageArtifact|null=null)=>{
  if(lock.current||blocked||!draft||!hydrated||!dispatchReady)throw new ItemError('OPERATION_PENDING');
  if(channel!=='file'&&!draft.text.trim()){setField('text');throw new ItemError('VALIDATION_ERROR');}
  if(draft.includeSummary&&(r.loading||r.error||!r.data)){setError('Actualiza el resumen antes de prepararlo.');throw new ItemError('SUMMARY_CHANGED');}
  try{if(channel==='whatsapp')whatsappUrl(draft.phone,text);}catch(e){setField(e instanceof ItemError?e.field??'text':'text');throw e;}
  await run(async()=>{await drafts.write(scope,draft);return dispatch.prepare({business_id:scope.businessId,job_id:scope.jobId,operation_key:randomUUID(),channel,phone:channel==='file'?'':draft.phone,content_text:text,artifact});},true);
 };
 const openText=()=>run(()=>dispatch.open(async()=>{
  if(!alive.current)throw Error();const request=dispatch.current!.request;
  if(request.channel==='whatsapp'){await Linking.openURL(whatsappUrl(request.phone,request.content_text));return 'opened';}
  if(Platform.OS==='web'){
   const web=globalThis as typeof globalThis&{navigator?:{share?:(data:{title:string;text:string})=>Promise<void>}};
   if(!web.navigator?.share)throw new ItemError('SHARE_UNAVAILABLE');
   try{await web.navigator.share({title:'Resumen del trabajo',text:request.content_text});}catch(e){if(e instanceof Error&&e.name==='AbortError')return 'cancelled';throw e;}
  }else{const response=await Share.share({title:'Resumen del trabajo',message:request.content_text});if(response.action===Share.dismissedAction)return 'cancelled';}
  return 'unconfirmed';
 }));
 const shareFile=async(file:ShareFile,artifact:MessageArtifact)=>{
  const expected=dispatch.current?.request.artifact;
  if(!expected||!(['name','mime','media_id','page','total_pages','content_text'] as const).every(k=>expected[k]===artifact[k])){setError('El archivo cambió. Conserva la preparación y crea otra antes de compartir.');return;}
  await run(()=>dispatch.open(async()=>{if(!alive.current)throw Error();return fileRuntime.share(scope,file);}));
 };
 const previewText=frozen&&journal?journal.request.content_text:text;
 const textShareAvailable=Platform.OS!=='web'||typeof globalThis.navigator?.share==='function';
 const setAttachmentBusy=(busy:boolean)=>{if(activeDispatch.current===dispatch)setFilePreparing(busy);};
 if(hydratedScope!==scopeKey)return <Page><WorkMasthead label="COMUNICACIÓN"><SectionHeading title="Mensaje al cliente" prominent subtitle="Revisa, prepara y comparte. Tú decides cuándo enviarlo."/></WorkMasthead><DataState loading={!error} error={error} onRetry={()=>setHydrate(n=>n+1)}/></Page>;
 return <Page><WorkMasthead label="COMUNICACIÓN"><SectionHeading title="Mensaje al cliente" prominent subtitle={info.data?info.data.vehicle.description+' · '+info.data.customer.name:'Revisa, prepara y comparte. Tú decides cuándo enviarlo.'}/></WorkMasthead>
 <DataState loading={!hydrated} error={!hydrated?error:''} onRetry={()=>setHydrate(n=>n+1)}/>
 <DataState loading={!dispatchReady&&!dispatchError} error={dispatchError} onRetry={()=>setRestoreDispatch(n=>n+1)}/>
 {draftConflict?<Section title="Tu borrador sin guardar"><DataState error="El borrador cambió en otra pantalla. Tu borrador actual no se guardó: copia su contenido antes de salir; el otro borrador permanece guardado."/><Text>Teléfono:</Text><Text selectable style={longTextWrap}>{draft?.phone||'Sin teléfono'}</Text><Text>Mensaje:</Text><Text selectable style={longTextWrap}>{draft?.text||'Sin mensaje'}</Text></Section>:null}
 {hydrated&&!draft?<DataState loading={info.loading||settings.loading} error={info.error} onRetry={info.retry}/>:null}
 <CompletionNoticePanel service={noticeService} scope={scope} drafts={drafts} draft={draft} enabled={info.data?.job.status==='completed'} disabled={saving||filePreparing||!hydrated||!dispatchReady||frozen||draftConflict} onBlocked={setNoticeBusy} onDraft={d=>{if(d)initialized.current=true;setDraft(d);}}/>
 {hydrated&&draft?<>
  <DataState error={settings.error} onRetry={settings.retry}/>
  <Section title="Destinatario y mensaje">
  <FormStep number={1} title="Revisar contenido"/>
  <FieldInput label="Teléfono del destinatario" value={draft.phone} maxLength={40} keyboardType="phone-pad" disabled={blocked}
    helper="México: 10 dígitos. Otro país: incluye + y código de país. No cambia la ficha del cliente."
    message={field==='phone'?'Usa 10 dígitos para México o + seguido de código de país y número.':undefined} onChangeText={phone=>edit({phone})}/>
  <Accordion title="Usar una plantilla" description="Puedes editarla antes de compartir">
  <View style={styles.row}>{Object.entries(messageTemplates).map(([key,label])=><SelectionButton key={key} label={label} selected={draft.template===key} disabled={blocked||info.loading||!info.data} onPress={()=>setConfirm(key as MessageTemplate)} />)}</View>
  </Accordion>
  <FieldInput label="Mensaje editable" multiline numberOfLines={6} value={draft.text} maxLength={4000} disabled={blocked}
    message={field==='text'?'Escribe un mensaje. Para WhatsApp, el mensaje y resumen no pueden superar 16,000 caracteres.':undefined} onChangeText={text=>edit({text})}/>
  <CheckItem label="Incluir resumen de conceptos y saldo" status={draft.includeSummary?'checked':'unchecked'} disabled={blocked} onPress={()=>edit({includeSummary:!draft.includeSummary})}/>
  {draft.includeSummary?<><DataState loading={r.loading} error={r.error} onRetry={r.retry}/><ActionButton disabled={blocked} loading={r.loading} onPress={r.retry}>Actualizar resumen</ActionButton></>:null}
  </Section>
  <WorkReveal><Section title="Vista previa" tone="summary"><FormStep number={2} title="Comprobar lo que verá el cliente"/><Text selectable style={longTextWrap}>{previewText}</Text>
  <InfoHint>Sin notas internas, costos de compra ni enlaces privados. El resumen no acredita pago ni cobertura de garantía.</InfoHint>
  {draft.includeSummary?<InfoHint>Resumen preparado con la última consulta. Actualízalo si cambian los conceptos o pagos.</InfoHint>:null}
  </Section>
  </WorkReveal>
  <Section title="Preparar para compartir">
  <FormStep number={3} title="Elegir texto o archivo"/>
  <AttachmentSharePanel service={mediaService} scope={scope} text={previewText} selection={draft.fileSelection??null} onSelect={fileSelection=>edit({fileSelection})} onPrepare={a=>prepare('file',a)} onShare={shareFile} disabled={blocked} shareEnabled={dispatch.canOpen&&!noticeBusy&&!saving&&!filePreparing&&journal?.request.channel==='file'} onBusy={setAttachmentBusy} summaryReady={!draft.includeSummary||!r.loading&&!r.error&&!!r.data}/>
  <DataState error={error}/>
  {!frozen?<><InfoHint>Preparar guarda el contenido revisado; no abre otra aplicación. Después podrás compartirlo.</InfoHint><ActionButton mode="contained" icon="whatsapp" accessibilityLabel="Preparar mensaje para WhatsApp" disabled={blocked} loading={saving} onPress={()=>void prepare('whatsapp').catch(()=>{})}>Preparar WhatsApp</ActionButton>{textShareAvailable?<ActionButton icon="share-variant" disabled={blocked} onPress={()=>void prepare('share').catch(()=>{})}>Preparar texto</ActionButton>:<InfoHint>Este navegador no permite compartir texto con otra aplicación. Selecciona la vista previa y cópiala manualmente.</InfoHint>}</>:null}
  </Section>
  {journal?<Section title="Preparación registrada">
   <StateLabel icon="message-outline" label={journal.phase==='preparing'?(intentMissing?'Preparación local no disponible.':'Registro pendiente: reintenta los mismos datos.'):journal.phase==='armed'?(intentMissing?'Preparación local no disponible.':dispatch.canOpen?'Contenido conservado antes de compartir.':'Preparación recuperada; resultado sin confirmar.'):messageOutcomeLabels[journal.outcome!]}/>
   <Text>Destinatario: {journal.request.phone||'Elegido al compartir el archivo'}</Text>{journal.phase!=='observed'||!journal.synced?<PendingTabWarning/>:null}
   {journal.phase==='preparing'?<ActionButton loading={saving} disabled={saving||filePreparing||!dispatchReady} onPress={()=>void run(()=>dispatch.prepare()).catch(()=>{})}>{intentMissing?'Comprobar y reintentar':'Reintentar preparación'}</ActionButton>:null}
   {journal.phase==='armed'?<>
    {dispatch.canOpen&&journal.request.channel!=='file'?<ActionButton mode="contained" icon={journal.request.channel==='whatsapp'?'whatsapp':'share-variant'} accessibilityLabel={journal.request.channel==='whatsapp'?'Abrir WhatsApp con esta preparación':'Compartir texto preparado'} disabled={saving||filePreparing} onPress={()=>void openText().catch(()=>{})}>{journal.request.channel==='whatsapp'?'Abrir WhatsApp':'Compartir texto preparado'}</ActionButton>:null}
    {!dispatch.canOpen?<Text>Una preparación anterior no tiene resultado confirmado. Comprueba qué ocurrió antes de continuar; revisa también cualquier otra pestaña o dispositivo abierto. Esta recuperación no volverá a abrir ninguna aplicación.</Text>:null}
    <ActionButton accessibilityLabel={dispatch.canOpen?'No compartir esta preparación':intentMissing?'Comprobar y registrar resultado no confirmado':'Registrar resultado no confirmado'} disabled={saving||filePreparing||!dispatchReady} onPress={()=>void run(()=>dispatch.resolveWithoutOpening()).catch(()=>{})}>{dispatch.canOpen?'No compartir':intentMissing?'Comprobar y marcar':'Marcar no confirmado'}</ActionButton>
   </>:null}
   {journal.phase==='observed'&&!journal.synced?<><Text>{localResultConflict?'Este resultado podría estar solo en esta pantalla; no cierres sin revisarlo.':'Resultado conservado en este dispositivo, pendiente de sincronizar.'}</Text><ActionButton accessibilityLabel="Reintentar registro del resultado" loading={saving} disabled={saving||filePreparing||!dispatchReady} onPress={()=>void run(()=>dispatch.sync()).catch(()=>{})}>Reintentar registro</ActionButton></>:null}
   <Text selectable style={longTextWrap}>{journal.request.content_text}</Text><Text>No confirma envío, entrega ni lectura.</Text>
  </Section>:null}
  {draft.lastAttempt?<Text>Intento anterior en este dispositivo: {draft.lastAttempt.outcome==='opened'?'WhatsApp abierto':draft.lastAttempt.outcome==='cancelled'?'Compartir cancelado':draft.lastAttempt.outcome==='downloaded'?'Descarga solicitada':'Resultado no confirmado'}. No confirma envío, entrega ni lectura.</Text>:null}
  {draft.lastAttempt?<><ActionButton onPress={()=>setShowLast(v=>!v)}>{showLast?'Ocultar':'Ver'} contenido del último intento</ActionButton>{showLast?<Section title="Contenido preparado"><Text selectable>Destinatario: {draft.lastAttempt.phone||'Seleccionado al compartir'}</Text><Text selectable style={longTextWrap}>{draft.lastAttempt.text}</Text>{draft.lastAttempt.file?<><Text>Archivo: {draft.lastAttempt.file.name}{draft.lastAttempt.file.page!==null?` · Página ${draft.lastAttempt.file.page+1} de ${draft.lastAttempt.file.total_pages}`:''}</Text>{draft.lastAttempt.file.content_text?<Text selectable style={longTextWrap}>{draft.lastAttempt.file.content_text}</Text>:null}</>:null}</Section>:null}</>:null}
 </>:null}
 <MessageHistoryPanel service={historyService} scope={scope} revision={historyRevision} timezone={timezone}/>
 <Portal><Dialog visible={exitAction!==null} onDismiss={()=>setExitAction(null)}><Dialog.Title>No se pudo guardar el mensaje</Dialog.Title><Dialog.Content><Text>Los últimos cambios podrían perderse si sales. Puedes quedarte y volver a intentarlo, o salir sin guardarlos. No se enviará ningún mensaje.</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setExitAction(null)}>Quedarme</ActionButton><ActionButton onPress={()=>{const action=exitAction;setExitAction(null);if(action)navigation.dispatch(action);}}>Salir sin guardar</ActionButton></Dialog.Actions></Dialog>
 <Dialog visible={confirm!==null} onDismiss={()=>setConfirm(null)}><Dialog.Title>Aplicar plantilla</Dialog.Title><Dialog.Content>{info.data?<Text variant="titleSmall">{info.data.vehicle.description+' · '+info.data.customer.name}</Text>:null}{confirm?<Text>Plantilla: {messageTemplates[confirm]}</Text>:null}<Text>Reemplazará el mensaje editable. El teléfono y la opción de resumen se conservan.</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setConfirm(null)}>Conservar mensaje</ActionButton><ActionButton onPress={()=>confirm&&apply(confirm)}>Reemplazar mensaje</ActionButton></Dialog.Actions></Dialog></Portal>
 </Page>;
}
