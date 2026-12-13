import { Accordion } from './Accordion';
import {RadioItem} from './RadioItem';
import {useCallback,useRef,useState,useEffect} from 'react';
import {Platform,View} from 'react-native';
import {Text,List} from 'react-native-paper';
import type {JobMediaService} from '../data/job-media';
import {mediaCategories,mediaMessage} from '../domain/job-media';
import {checkedMediaFile,summaryPages,type ShareFile} from '../domain/share-files';
import type {MessageScope,MessageSelection,MessageArtifact} from '../data/customer-message';
import {ActionButton,DataState} from './components';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
import {SummaryImage,type SummaryImageHandle} from './SummaryImage';
import {MediaPreview} from './MediaPreview';
import {InfoHint} from './secondary-feedback';
import {styles} from './shared';
export function AttachmentSharePanel({service,scope,text,selection,onSelect,onPrepare,onShare,onBusy,disabled,shareEnabled,summaryReady}:{service:JobMediaService;scope:MessageScope;text:string;selection:MessageSelection|null;onSelect:(s:MessageSelection|null)=>void;onPrepare:(a:MessageArtifact)=>Promise<void>;onShare:(f:ShareFile,a:MessageArtifact)=>Promise<void>;onBusy:(busy:boolean)=>void;disabled:boolean;shareEnabled:boolean;summaryReady:boolean}){
 const load=useCallback((signal:AbortSignal)=>service.list(scope,signal),[service,scope.actorId,scope.businessId,scope.jobId]);const r=useRemoteResource(load,false,mediaMessage);useRefreshOnFocus(r.retry);
 const ready=r.data?.filter(i=>i.state==='ready')??[],entry=selection?.kind==='media'?ready.find(i=>i.id===selection.id):undefined;
 const previewLoad=useCallback(async()=>entry?{id:entry.id,url:await service.url(scope,entry)}:null,[service,scope.actorId,scope.businessId,scope.jobId,entry]);const preview=useRemoteResource(previewLoad,false,mediaMessage);useRefreshOnFocus(preview.retry);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false),alive=useRef(true),image=useRef<SummaryImageHandle>(null);
 const [prepared,setPrepared]=useState<{file:ShareFile;artifact:MessageArtifact;key:string}|null>(null);
 const key=JSON.stringify(selection)+':'+text;
 useEffect(()=>{setPrepared(null);},[key]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const pages=summaryPages(text||'Escribe un mensaje para preparar una imagen.');const page=selection?.kind==='summary'?selection.page:0;
 const validPage=page<pages.length;
 const canShareCurrent=selection?.kind==='summary'?summaryReady&&validPage:!!entry&&!r.loading&&!r.error;
 const share=async()=>{
  if(disabled||lock.current||!selection)return;lock.current=true;setBusy(true);onBusy(true);setError('');
  let registering=false;try{
   let file:ShareFile,artifact:MessageArtifact;
   if(selection.kind==='media'){
    if(!entry||r.loading||r.error)throw Error();const data=await service.download(scope,entry);file=checkedMediaFile(entry,data.bytes,data.mime,data.sha256);
    artifact={name:file.name,mime:file.mime,media_id:entry.id,page:null,total_pages:null,content_text:null};
   }else{
    if(!summaryReady||!validPage||!text.trim()||!image.current)throw Error();file=await image.current.capture();
    artifact={name:file.name,mime:file.mime,media_id:null,page,total_pages:pages.length,content_text:pages[page].join('\n')};
   }
   if(!alive.current)return;registering=true;await onPrepare(artifact);
   if(alive.current)setPrepared({file,artifact,key});
  }catch{if(alive.current&&!registering)setError('No se pudo preparar este archivo. Conserva el mensaje; actualiza el adjunto o comparte solo texto.');}
  finally{lock.current=false;onBusy(false);if(alive.current)setBusy(false);}
 };
 return <Accordion title="Agregar archivo o imagen del resumen" titleNumberOfLines={0}>
 <InfoHint>Elige un archivo y revisa su contenido. No se enviarán notas ni descripciones internas como leyenda.</InfoHint>
 <View role="radiogroup" accessibilityLabel="Archivo del mensaje">
 <RadioItem value="none" label="Sin archivo" status={selection===null?'checked':'unchecked'} disabled={disabled||busy} onPress={()=>onSelect(null)}/>
 <RadioItem value="summary" label="Imagen de la vista previa" status={selection?.kind==='summary'?'checked':'unchecked'} disabled={disabled||busy} onPress={()=>onSelect({kind:'summary',page:0})}/>
 <DataState loading={r.loading} error={r.error} onRetry={r.retry}/>
 {!r.loading&&!r.error&&!ready.length?<Text>No hay archivos guardados listos para compartir. Agrégalos desde el detalle del trabajo.</Text>:null}
 {ready.map(e=><RadioItem value={e.id} key={e.id} label={`${e.kind==='photo'?'Foto':'Video'} · ${mediaCategories[e.category]} · ${(e.size_bytes/1024/1024).toFixed(1)} MB`} status={entry?.id===e.id?'checked':'unchecked'} disabled={disabled||busy||r.loading} onPress={()=>onSelect({kind:'media',id:e.id})}/>)}
 </View>
 {selection?.kind==='media'?<><DataState loading={preview.loading} error={preview.error} onRetry={preview.retry}/>{entry&&preview.data?.id===entry.id?<MediaPreview key={preview.data.url} uri={preview.data.url} kind={entry.kind}/>:null}{!entry&&!r.loading?<Text>El archivo seleccionado ya no está disponible. Actualiza o elige otro.</Text>:null}</>:null}
 {selection?.kind==='summary'?<><Text>Imagen {page+1} de {pages.length}. Comparte cada página que necesites.</Text>{validPage?<SummaryImage ref={image} lines={pages[page]} page={page} total={pages.length}/>:<Text>El contenido cambió. Selecciona de nuevo la imagen para empezar en la primera página.</Text>}
 <View style={styles.row}>{page>0?<ActionButton disabled={disabled||busy} onPress={()=>onSelect({kind:'summary',page:page-1})}>Página anterior</ActionButton>:null}{page+1<pages.length?<ActionButton disabled={disabled||busy} onPress={()=>onSelect({kind:'summary',page:page+1})}>Página siguiente</ActionButton>:null}</View></>:null}
 <DataState error={error}/>
 {busy?<Text>Preparando archivo. No se abrirá otra aplicación hasta que pulses Compartir archivo preparado.</Text>:null}
 {selection?<><Text>El archivo se comparte aparte del mensaje. En WhatsApp, elige el destinatario y verifica el archivo antes de enviarlo.</Text>{Platform.OS==='web'?<Text>Si el navegador no permite compartir archivos, se solicitará una descarga para que lo adjuntes manualmente.</Text>:null}<ActionButton icon="file-check" disabled={disabled} loading={busy} onPress={()=>void share()}>Preparar archivo</ActionButton>{prepared?.key===key?<><Text>Archivo preparado · {(prepared.file.bytes.length/1024/1024).toFixed(1)} MB</Text>{canShareCurrent&&shareEnabled?<ActionButton icon="share-variant" disabled={busy} onPress={()=>void onShare(prepared.file,prepared.artifact)}>Compartir archivo preparado</ActionButton>:<Text>No se volverá a compartir automáticamente. Consulta el estado de la preparación antes de crear otra.</Text>}</>:null}</>:null}
 </Accordion>;
}
