import { Accordion } from './Accordion';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {useDetailCopyRegistration} from './DetailCopyGuard';
import { Dialog } from './AppDialog';
import { SelectionButton } from './SelectionButton';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {MediaDraftConflict,MediaDraftSession} from '../data/media-drafts';
import {longTextWrap} from './text-wrap';
import { Linking, Platform, View } from 'react-native';
import { List, Portal, Text } from 'react-native-paper';
import { ProcessProgress } from './LoadingFeedback';
import { randomUUID } from 'expo-crypto';
import { MediaError, mediaCategories, mediaMessage, mediaReservation, type MediaCategory, type MediaEntry, type MediaKind, type MediaScope } from '../domain/job-media';
import type { JobMediaService } from '../data/job-media';
import type { MediaRuntime } from '../data/media-runtime-types';
import type { MediaDraft } from '../data/media-drafts';
import { ActionButton, DataState } from './components';
import { Section, styles } from './shared';
import { OptionalNote } from './OptionalNote';
import { MediaPreview } from './MediaPreview';
import { RecordRow } from './forms';
import { InfoHint, StateLabel } from './secondary-feedback';
import { useRemoteResource, useRefreshOnFocus } from './useRemoteResource';
import {focusAttentionFeedback} from './attention-feedback';

function releaseSilently(release:()=>void|Promise<void>){try{void Promise.resolve(release()).catch(()=>{});}catch{/* The view is already leaving; no file cleanup is implied. */}}
function mediaCopyText(d:MediaDraft){return `Datos del adjunto (el archivo no se recupera en esta copia)\nTipo: ${d.source.kind==='photo'?'Foto':'Video'}\nCategoría: ${mediaCategories[d.category]}\nDescripción: ${d.caption||'Sin descripción'}`;}
export function JobMediaPanel({ scope, service, runtime }: { scope: MediaScope; service: JobMediaService; runtime: MediaRuntime }) {
  const {actorId,businessId,jobId}=scope;const editorDrafts=useMemo(()=>new MediaDraftSession(runtime.drafts),[runtime.drafts]);
  const copyScope=JSON.stringify([actorId,businessId,jobId]);const [conflictCopy,setConflictCopy]=useState<{scope:string;draft:MediaDraft}|null>(null);
  const copyActive=conflictCopy?.scope===copyScope;
  const copyText=copyActive?mediaCopyText(conflictCopy.draft):undefined;
  const [unconfirmedDraft,setUnconfirmedDraft]=useState<MediaDraft|null>(null);
  const protectedText=[copyText,unconfirmedDraft?mediaCopyText(unconfirmedDraft):undefined].filter(Boolean).join('\n\n')||undefined;
  useDetailCopyRegistration(!!protectedText,protectedText);
  const load=useCallback((signal:AbortSignal)=>service.list({actorId,businessId,jobId},signal),[actorId,businessId,jobId,service]);
  const resource=useRemoteResource(load,false,mediaMessage); useRefreshOnFocus(resource.retry);
  const [draft,setDraft]=useState<MediaDraft|null>(null), [hydrated,setHydrated]=useState(false), [error,setError]=useState(''),[draftError,setDraftError]=useState('');
  const [busy,setBusy]=useState(''),[progress,setProgress]=useState(0),[confirmDiscard,setConfirmDiscard]=useState(false),[notice,setNotice]=useState('');
  const integrityBlocked=error===mediaMessage(new MediaError('INTEGRITY'))||error===mediaMessage(new MediaError('MISSING'));
  const [preview,setPreview]=useState<{uri:string;kind:MediaKind;remote:boolean}|null>(null);
  const active=useRef(false), locked=useRef(false), controller=useRef<AbortController|null>(null), previewRelease=useRef<(()=>void|Promise<void>)|null>(null);
  const headingId=useId(),recoveryId=useId(),recoveryOrigin=useRef<Element|null|undefined>(undefined),routeActive=useRef(false),[recoveryResult,setRecoveryResult]=useState(0);
  useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;recoveryOrigin.current=undefined;};},[]));
  useEffect(()=>{const origin=recoveryOrigin.current;if(origin===undefined||!hydrated&&!error)return;recoveryOrigin.current=undefined;if(Platform.OS==='web'&&routeActive.current)focusAttentionFeedback(document.getElementById(error?recoveryId:headingId),origin,document);},[recoveryResult,hydrated,error,recoveryId,headingId]);
  const current=useRef<MediaDraft|null>(null);
  useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);
  const restore=useCallback(async()=>{
    if(locked.current)return; locked.current=true; setError('');setHydrated(false);
    try {const stored=await editorDrafts.initialize({actorId,businessId,jobId}); if(active.current){current.current=stored;setDraft(stored);setHydrated(true);}}
    catch(e){if(active.current)setError(mediaMessage(e));}finally{locked.current=false;if(active.current)setRecoveryResult(n=>n+1);}
  },[actorId,businessId,jobId,editorDrafts]);
  useEffect(()=>{void restore();},[restore]);
  useEffect(()=>{
    let cancelled=false,release:(()=>void|Promise<void>)|undefined;
    setPreview(null);
    if(draft)void runtime.preview(scope,draft.id,draft.prepared??draft.source).then(value=>{if(cancelled)releaseSilently(value.release);else{release=value.release;previewRelease.current=release;setPreview({uri:value.uri,kind:draft.source.kind,remote:false});}}).catch(e=>{if(!cancelled)setError(currentError=>currentError||mediaMessage(e));});
    return()=>{cancelled=true;if(previewRelease.current===release)previewRelease.current=null;if(release)releaseSilently(release);};
  },[draft?.id,draft?.prepared?.uri,actorId,businessId,jobId,runtime]);
  function reportConflict(e:unknown){if(e instanceof MediaDraftConflict){if(current.current){const captured=current.current;setConflictCopy(existing=>existing?.scope===copyScope?existing:{scope:copyScope,draft:captured});}setUnconfirmedDraft(null);setHydrated(false);setError('Otro borrador cambió. No se reemplazó; vuelve a consultar.');return true;}return false;}
  async function persist(next:MediaDraft){current.current=next;if(active.current){setUnconfirmedDraft(next);setDraft(next);}await editorDrafts.write(scope,next);if(active.current&&current.current===next){setUnconfirmedDraft(null);setDraftError('');}}
  function edit(patch:Partial<MediaDraft>){const d=current.current;if(copyActive||!d||d.pending||locked.current)return;const next={...d,...patch};if(d.prepared&&patch.prepared===null)setError(previous=>previous===mediaMessage(new MediaError('MISSING'))||previous===mediaMessage(new MediaError('INTEGRITY'))?'':previous);current.current=next;setUnconfirmedDraft(next);setDraft(next);void editorDrafts.write(scope,next).then(()=>{if(active.current&&current.current===next){setUnconfirmedDraft(null);setDraftError('');}}).catch(e=>{if(active.current&&current.current===next&&!reportConflict(e))setDraftError(mediaMessage(e));});}
  async function prepare(sourceDraft:MediaDraft){
    const abort=new AbortController();controller.current=abort;if(active.current){setBusy('Preparando archivo');setProgress(0);}
    let lease:{release():void|Promise<void>}|undefined;
    try{lease=await runtime.hold(scope,sourceDraft.id,abort.signal);const prepared=await runtime.prepare(scope,sourceDraft.id,sourceDraft.source,sourceDraft.quality,abort.signal,value=>{if(active.current)setProgress(Math.min(1,Math.max(0,value)));});if(abort.signal.aborted||!active.current)return;try{await persist({...sourceDraft,prepared});}catch(e){if(e instanceof MediaDraftConflict&&active.current)setNotice('No se pudo asociar el archivo preparado a este borrador. Puede quedar una copia local; la otro borrador no se modificó.');throw e;}}
    finally{controller.current=null;await lease?.release();}
  }
  async function pick(kind:MediaKind,camera:boolean){
    if(copyActive||locked.current||!hydrated||current.current)return;locked.current=true;setBusy('Seleccionando archivo');setError('');setNotice('');
    try{const id=randomUUID(),source=await runtime.pick(scope,id,kind,camera);if(!source)return;
      const next:MediaDraft={schema_version:1,id,category:'progress',caption:'',quality:'1080',source,prepared:null,pending:null};
      if(!active.current){try{await runtime.cleanup(scope,next);}catch{/* A temporary local copy may remain; no draft or remote effect was created. */}return;}
      try { await persist(next); }
      catch(e) {
        if(e instanceof MediaDraftConflict) {
          // Only a newly selected, unreferenced file may be cleaned here.
          try { const saved=await runtime.drafts.read(scope); if(saved?.id===next.id)throw new Error('File may be in use'); await runtime.cleanup(scope,next); }
          catch { if(active.current)setNotice('No se pudo liberar la copia local del archivo seleccionado.'); }
        }
        throw e;
      }
      if(!active.current)return;await prepare(next);
    }catch(e){if(active.current&&!reportConflict(e))setError(e instanceof MediaError?mediaMessage(e):'No se pudo seleccionar o preparar el archivo. Intenta de nuevo.');}finally{locked.current=false;if(active.current)setBusy('');}
  }
  async function retryPrepare(){if(copyActive||locked.current||!current.current||current.current.pending)return;locked.current=true;setError('');try{await prepare(current.current);}catch(e){if(active.current&&!reportConflict(e))setError(e instanceof MediaError?mediaMessage(e):'No se pudo preparar el archivo. Intenta de nuevo.');}finally{locked.current=false;if(active.current)setBusy('');}}
  async function save(){
    const d=current.current;if(copyActive||locked.current||!d?.prepared)return;locked.current=true;setBusy('Guardando adjunto');setError('');setNotice('');
    try{
      const request=d.pending??mediaReservation(scope,d.id,d.prepared,d.category,d.caption), frozen={...d,pending:request};
      // Persist the exact reservation and bytes before the first remote effect.
      await persist(frozen);const bytes=await runtime.body(scope,d.id,d.prepared);
      await service.save(scope,request,bytes);
      let cleared=false;try{cleared=await editorDrafts.clear(scope,frozen);}catch{/* The attachment is confirmed; the local capture must be reread. */}
      if(!cleared){if(active.current){setHydrated(false);setError('El adjunto se guardó, pero no se pudo confirmar el estado de el borrador. Vuelve a consultar.');resource.retry();}return;}
      current.current=null;let previewReleased=true;try{await previewRelease.current?.();}catch{previewReleased=false;}finally{previewRelease.current=null;}
      if(active.current){setDraft(null);setPreview(null);setNotice('Adjunto guardado en el trabajo.');resource.retry();}
      try{if(!previewReleased)throw Error('Preview release failed');await runtime.cleanup(scope,frozen);}catch{if(active.current)setNotice('Adjunto guardado. No se pudo liberar su copia local; podría seguir ocupando espacio en este dispositivo.');}
    }catch(e){if(active.current&&!reportConflict(e))setError(mediaMessage(e));}finally{locked.current=false;if(active.current)setBusy('');}
  }
  async function discard(){
    const d=current.current;if(copyActive||locked.current||!d||d.pending)return;
    locked.current=true;setBusy('Descartando borrador');setError('');
    try{
      if(!await editorDrafts.clear(scope,d)){if(active.current){setConfirmDiscard(false);setHydrated(false);setError('El borrador cambió. No se descartó; vuelve a consultar.');}return;}current.current=null;let previewReleased=true;try{await previewRelease.current?.();}catch{previewReleased=false;}finally{previewRelease.current=null;}
      if(active.current){setUnconfirmedDraft(null);setDraft(null);setPreview(null);setDraftError('');setConfirmDiscard(false);}
      try{if(!previewReleased)throw Error('Preview release failed');await runtime.cleanup(scope,d);}catch{if(active.current)setNotice('Borrador descartado. No se pudo liberar su copia local; podría seguir ocupando espacio en este dispositivo.');}
    }catch(e){if(active.current){setConfirmDiscard(false);setError(mediaMessage(e));}}
    finally{locked.current=false;if(active.current)setBusy('');}
  }
  async function open(entry:MediaEntry){if(locked.current)return;locked.current=true;setBusy('Abriendo adjunto');setError('');try{const uri=await service.url(scope,entry);if(active.current)setPreview({uri,kind:entry.kind,remote:true});}catch(e){if(active.current)setError(mediaMessage(e));}finally{locked.current=false;if(active.current)setBusy('');}}
  return <Section title="Fotos y videos" headingId={headingId}>
    <InfoHint>Archivos privados del negocio. Videos de hasta 30 segundos; no se envían automáticamente al cliente.</InfoHint>
    {Platform.OS==='web'?<InfoHint>En computadora, las fotos se reducen. El video debe ser MP4 de hasta 20 MB y venir ya en 1080p o menos; aquí no se comprime.</InfoHint>:null}
    <View nativeID={recoveryId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={!hydrated&&!error} error={error||draftError} onRetry={!hydrated?()=>{if(locked.current)return;if(Platform.OS==='web')recoveryOrigin.current=document.activeElement;void restore();}:undefined}/></View>
    {notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}
    {conflictCopy?.scope===copyScope?<Section title="Tu borrador sin guardar"><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir; revisa el archivo al recuperar la otro borrador. Para continuar editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{`Tipo: ${conflictCopy.draft.source.kind==='photo'?'Foto':'Video'}\nCategoría: ${mediaCategories[conflictCopy.draft.category]}\nDescripción: ${conflictCopy.draft.caption||'Sin descripción'}`}</Text><DiscardUnsavedCopyButton onDiscard={()=>setConflictCopy(null)} focusReturnId={headingId}/></Section>:null}
    {!draft&&hydrated&&resource.data&&resource.data.length<20?<View style={styles.row}>
      <ActionButton icon="image-plus" disabled={copyActive||!!busy} onPress={()=>void pick('photo',false)}>Agregar foto</ActionButton>
      <ActionButton icon="video-plus" disabled={copyActive||!!busy} onPress={()=>void pick('video',false)}>Agregar video</ActionButton>
      {Platform.OS!=='web'?<><ActionButton icon="camera" disabled={copyActive||!!busy} onPress={()=>void pick('photo',true)}>Tomar foto</ActionButton><ActionButton icon="video" disabled={copyActive||!!busy} onPress={()=>void pick('video',true)}>Grabar video</ActionButton></>:null}
    </View>:null}
    {resource.data&&!draft?<Text variant="bodySmall">{resource.data.length===20?'Este trabajo ya tiene 20 fotos y videos, el máximo por trabajo.':`${resource.data.length} de 20 fotos y videos. Las fotos se reducen antes de subirlas.`}</Text>:null}
    {busy?<><Text accessibilityLiveRegion="polite">{busy}{busy==='Preparando archivo'?` · ${Math.round(progress*100)}%`:''}</Text>{busy==='Preparando archivo'?<ProcessProgress progress={progress} label="Preparando archivo"/>:null}</>:null}
    {draft&&hydrated?<>
      <StateLabel icon={draft.pending?'cloud-clock-outline':'content-save-outline'} label={draft.pending?'Carga pendiente de confirmar':'Borrador seleccionado'}/>
      {preview&&!preview.remote?<MediaPreview key={preview.uri} uri={preview.uri} kind={preview.kind}/>:null}
      <Text variant="labelLarge">Tipo de archivo</Text>
      <View style={styles.row}>{Object.entries(mediaCategories).filter(([key])=>key!=='vehicle'||draft.source.kind==='photo').map(([key,label])=><SelectionButton key={key} label={label} selected={draft.category===key} disabled={copyActive||!!busy||!!draft.pending} onPress={()=>edit({category:key as MediaCategory})} />)}</View>
      {draft.source.kind==='video'?<>
       <Text variant="labelLarge">{Platform.OS==='web'?'Resolución máxima del original':'Preparación del video'}</Text>
       <View style={styles.row}>{(['1080','720'] as const).map(quality=><SelectionButton key={quality} disabled={copyActive||!!busy||!!draft.pending} selected={quality===draft.quality} accessibilityLabel={`${Platform.OS==='web'?'Validar original hasta':'Preparar hasta'} ${quality}p`} onPress={()=>edit({quality,prepared:null})} label={Platform.OS==='web'?`Original hasta ${quality}p`:quality==='1080'?'1080p':'720p · Ahorrar datos'} />)}</View>
       {Platform.OS==='web'?<InfoHint>Se comprueba la resolución elegida, pero no se reduce el video. Si la supera, usa un archivo de menor resolución.</InfoHint>:null}
      </>:null}
      <OptionalNote label="Descripción del archivo" value={draft.caption} onChange={caption=>edit({caption})} disabled={copyActive||!!busy||!!draft.pending} maxLength={500}/>
      <Text>{draft.prepared?`${Platform.OS==='web'&&draft.source.kind==='video'?'Video original validado':'Archivo preparado'} · ${(draft.prepared.bytes/1024/1024).toFixed(1)} MB · ${draft.prepared.width} × ${draft.prepared.height}`:`Original · ${(draft.source.bytes/1024/1024).toFixed(1)} MB`}</Text>
      {draft.prepared?<ActionButton mode="contained" icon="cloud-upload" loading={busy==='Guardando adjunto'} disabled={copyActive||!!busy||integrityBlocked} onPress={()=>void save()}>{integrityBlocked?'Carga no disponible':draft.pending?'Reintentar la misma carga':'Guardar en el trabajo'}</ActionButton>:<ActionButton mode="contained" loading={busy==='Preparando archivo'} disabled={copyActive||!!busy||integrityBlocked} onPress={()=>void retryPrepare()}>{integrityBlocked?'Preparación no disponible':'Preparar archivo'}</ActionButton>}
      {!draft.pending?<Accordion title="Opciones de el borrador" titleNumberOfLines={0}><ActionButton disabled={copyActive||!!busy} onPress={()=>setConfirmDiscard(true)}>Descartar borrador</ActionButton></Accordion>:integrityBlocked?null:<Text variant="bodySmall">Reintenta la misma carga para evitar duplicados. Si hubo un error de almacenamiento, no cierres la app hasta resolverlo.</Text>}
    </>:null}
    {preview?.remote?<><MediaPreview key={preview.uri} uri={preview.uri} kind={preview.kind}/><Text variant="bodySmall">Vista privada temporal. Si caduca, vuelve a abrir el adjunto.</Text><ActionButton onPress={()=>setPreview(null)}>Cerrar vista</ActionButton></>:null}
    {error&&Platform.OS!=='web'?<ActionButton icon="cog-outline" onPress={()=>void Linking.openSettings().catch(()=>setError('Abre los ajustes de la app desde el dispositivo.'))}>Abrir ajustes del dispositivo</ActionButton>:null}
    <DataState loading={resource.loading&&!resource.data} error={resource.error} onRetry={resource.retry} empty={resource.data?.length===0?'Aún no hay adjuntos en este trabajo.':undefined}/>
    <ActionButton icon="refresh" loading={resource.loading} onPress={resource.retry}>Actualizar adjuntos</ActionButton>
    {resource.data?.map((entry,index)=><RecordRow key={entry.id} title={`${entry.kind==='photo'?'Foto':'Video'} ${index+1} · ${mediaCategories[entry.category]}`}>
      <StateLabel icon={entry.state==='ready'?'file-check-outline':'cloud-clock-outline'} label={entry.state==='ready'?'Disponible para consultar':'Carga incompleta'}/>
      <Text variant="bodySmall">{(entry.size_bytes/1024/1024).toFixed(1)} MB · {entry.width} × {entry.height}</Text>
      {entry.caption?<Text variant="bodyLarge">{entry.caption}</Text>:null}
      {entry.state==='ready'?<ActionButton icon={entry.kind==='photo'?'image':'play'} accessibilityLabel={`Ver ${entry.kind==='photo'?'foto':'video'} ${index+1}: ${mediaCategories[entry.category]}`} disabled={!!busy} onPress={()=>void open(entry)}>Ver {entry.kind==='photo'?'foto':'video'}</ActionButton>:<InfoHint>La persona que inició la carga debe reintentar desde su dispositivo.</InfoHint>}
    </RecordRow>)}
    <Portal><Dialog visible={confirmDiscard} dismissable={!busy} onDismiss={()=>{if(!busy)setConfirmDiscard(false);}}><Dialog.Title>Descartar borrador</Dialog.Title><Dialog.Content>{draft?<Text variant="titleSmall">{draft.source.kind==='photo'?'Foto':'Video'} · {mediaCategories[draft.category]}</Text>:null}<Text>Se quitará este borrador de la app. El archivo original de tu galería no se modifica.</Text></Dialog.Content><Dialog.Actions><ActionButton disabled={!!busy} onPress={()=>setConfirmDiscard(false)}>Conservar borrador</ActionButton><ActionButton disabled={copyActive||!!busy} onPress={()=>void discard()}>Descartar borrador</ActionButton></Dialog.Actions></Dialog></Portal>
  </Section>;
}
