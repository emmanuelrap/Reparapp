import {PendingTabWarning} from './PendingTabWarning';
import { Dialog } from './AppDialog';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import { Portal, Text } from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import {CompletionActions,type CompletionAction} from '../data/completion-action';
import type {CompletionNoticeService} from '../data/completion-notice';
import {completionMessage,type NoticeHandling} from '../domain/completion-notice';
import {ItemError} from '../domain/job-items';
import type {MessageDrafts,MessageDraft,MessageScope} from '../data/customer-message';
import {createReceptionStorage} from '../data/reception-storage';
import {ActionButton,DataState} from './components';import {Section} from './shared';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
function errorMessage(e:unknown){
 const messages:Record<string,string>={SETUP_REQUIRED:'El aviso de terminación aún no está disponible. Puedes preparar tu mensaje manualmente.',NOTICE_STALE:'El trabajo cambió y este aviso ya no está vigente.',NOTICE_HANDLED:'Otro integrante ya atendió este aviso.',CAPTURE_CHANGED:'Tu borrador cambió. No lo reemplazamos al recuperar el aviso.',STORAGE_ERROR:'No se pudo conservar o recuperar el borrador. Reintenta sin borrar datos.',ACCESS_DENIED:'Comprueba que tu sesión siga teniendo acceso al negocio.'};
 return e instanceof ItemError&&messages[e.code]||'No se confirmó el registro del aviso. Vuelve a intentarlo con los mismos datos; no se abrirá WhatsApp.';
}
export function CompletionNoticePanel({service,scope,drafts,draft,enabled,disabled,onBlocked,onDraft}:{service:CompletionNoticeService;scope:MessageScope;drafts:MessageDrafts;draft:MessageDraft|null;enabled:boolean;disabled:boolean;onBlocked:(blocked:boolean)=>void;onDraft:(draft:MessageDraft|null)=>void}){
 const actions=useMemo(()=>new CompletionActions(createReceptionStorage(),drafts,service),[drafts,service]);
 const [pending,setPending]=useState<CompletionAction|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false),[attempt,setAttempt]=useState(0),[confirm,setConfirm]=useState<NoticeHandling|'release'|null>(null);
 const alive=useRef(true),lock=useRef(false);
 const load=useCallback((signal:AbortSignal)=>enabled?service.read(scope,signal):Promise.resolve(null),[service,scope.actorId,scope.businessId,scope.jobId,enabled]);
 const r=useRemoteResource(load,false,errorMessage);useRefreshOnFocus(r.retry);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let active=true;setReady(false);void actions.read(scope).then(v=>{if(active){setPending(v);setReady(true);setError('');}}).catch(e=>{if(active)setError(errorMessage(e));});return()=>{active=false;};},[actions,scope.actorId,scope.businessId,scope.jobId,attempt]);
 useEffect(()=>{onBlocked(!ready||busy||!!pending);},[ready,busy,pending,onBlocked]);
 const run=async(work:()=>Promise<unknown>,expected:Pick<MessageDraft,'phone'|'text'|'includeSummary'>|null=null)=>{
  if(lock.current||!ready)return;lock.current=true;setBusy(true);setError('');setConflict(false);setConfirm(null);
  try{await work();r.retry();}catch(e){if(alive.current){setError(errorMessage(e));setConflict(e instanceof ItemError&&['NOTICE_STALE','NOTICE_HANDLED','CAPTURE_CHANGED'].includes(e.code));}}
  finally{
   try{const [p,d]=await Promise.all([actions.read(scope),drafts.read(scope)]);if(alive.current){setPending(p);if(expected&&d&&d.phone===expected.phone&&d.text===expected.text&&d.includeSummary===expected.includeSummary)onDraft(d);}}
   catch(e){if(alive.current){setReady(false);setError(errorMessage(e));}}
   lock.current=false;if(alive.current)setBusy(false);
  }
 };
 const choose=(handling:NoticeHandling)=>{if(disabled||busy||!ready||pending||!r.data||r.data.handling)return;setConfirm(handling);};
 const confirmAction=()=>{
  if(confirm==='release'&&pending)void run(()=>actions.release(scope,pending.operationKey));
  else if(confirm&&r.data&&!disabled&&!pending){
   const notice=r.data,handling=confirm as NoticeHandling;
   const expected=handling==='used'?{phone:notice.snapshot.phone??'',text:completionMessage(notice),includeSummary:notice.snapshot.settings.include_summary_default}:null;
   void run(async()=>{if(handling==='used'&&draft)await drafts.write(scope,draft);return actions.begin(scope,notice,handling,randomUUID(),draft);},expected);
  }
 };
 return <>
 {!ready||pending||error?<Section title="Aviso de terminación">
  <DataState loading={!ready&&!error} error={error} onRetry={!ready?()=>setAttempt(n=>n+1):undefined}/>
  {pending?<><Text>Hay un registro pendiente. Conservamos el mensaje y los mismos datos para reintentar; esto no comparte contenido.</Text><PendingTabWarning/><ActionButton disabled={disabled||busy} loading={busy} onPress={()=>void run(()=>actions.retry(scope),pending.capture)}>Reintentar registro del aviso</ActionButton>{conflict?<ActionButton disabled={disabled||busy} onPress={()=>setConfirm('release')}>Conservar mensaje y cerrar pendiente</ActionButton>:null}</>:null}
 </Section>:null}
 {enabled?<DataState loading={r.loading} error={r.error} onRetry={r.retry}/>:null}
 {ready&&!pending&&r.data?.handling===null?<Section title="Trabajo terminado · aviso pendiente">
  {r.data.snapshot_mode==='recovered'?<Text>Este aviso se recuperó con los datos y ajustes actuales. Revisa el contenido antes de usarlo.</Text>:<Text>Sugerencia conservada al terminar el trabajo.</Text>}
  <Text selectable>{completionMessage(r.data)}</Text>
  <Text>Incorporar reemplaza el mensaje editable y el teléfono; no abre WhatsApp. Omitir solo atiende este aviso.</Text>
  <ActionButton mode="outlined" disabled={disabled||busy||r.loading} onPress={()=>choose('used')}>Incorporar al borrador</ActionButton>
  <ActionButton disabled={disabled||busy||r.loading} onPress={()=>choose('dismissed')}>Omitir aviso</ActionButton>
 </Section>:null}
 {r.data?.handling?<Text>Aviso {r.data.handling==='used'?'incorporado al borrador':'omitido'}. No confirma envío al cliente.</Text>:null}
 <Portal><Dialog visible={confirm!==null} onDismiss={()=>setConfirm(null)}><Dialog.Title>{confirm==='used'?'Incorporar aviso':confirm==='dismissed'?'Omitir aviso':'Cerrar pendiente local'}</Dialog.Title><Dialog.Content><Text>{confirm==='used'?'Se reemplazarán el mensaje, teléfono y opción de resumen por la sugerencia. El borrador se guardará antes de registrar el aviso.':confirm==='dismissed'?'Se marcará este aviso como omitido para el negocio. Tu mensaje no cambia.':'Se conserva tu mensaje y se cierra este guardado pendiente. El aviso del negocio no se modifica.'}</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setConfirm(null)}>Volver</ActionButton><ActionButton disabled={disabled||busy} onPress={confirmAction}>Confirmar</ActionButton></Dialog.Actions></Dialog></Portal>
 </>;
}
