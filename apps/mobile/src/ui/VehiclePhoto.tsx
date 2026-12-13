import {PendingTabWarning} from './PendingTabWarning';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {AppState,Image,Platform,View} from 'react-native';
import {Text} from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import {ItemError} from '../domain/job-items';
import {coverMessage,coverReadMessage,type VehicleCover,type CoverScope,type CoverRequest} from '../domain/vehicle-cover';
import type {MediaEntry} from '../domain/job-media';
import type {JobMediaService} from '../data/job-media';
import type {VehicleCovers,CoverDrafts,PhotoCursor} from '../data/vehicle-cover';
import {ActionButton,DataState,workshopDate} from './components';
import {RecordRow} from './forms';
import {styles} from './shared';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
import {focusAttentionFeedback} from './attention-feedback';
export function useCoverBatch(service:VehicleCovers,actorId:string,businessId:string,vehicleIds:string[]){
 const key=[...new Set(vehicleIds)].sort().join(',');
 const load=useCallback((signal:AbortSignal)=>key?service.read(actorId,businessId,key.split(','),signal):Promise.resolve([]),[service,actorId,businessId,key]);
 const r=useRemoteResource(load,false,coverReadMessage);useRefreshOnFocus(r.retry);
 return{...r,cover:(id:string)=>r.loading||r.error?undefined:r.data?.find(c=>c.vehicle_id===id)};
}
// Return keyboard focus to the screen heading only when the retry control disappears.
export function PhotoQueryState({error,loading,onRetry,headingId}:{error:string;loading:boolean;onRetry:()=>void;headingId:string}){
 const origin=useRef<Element|null|undefined>(undefined),active=useRef(false);
 useFocusEffect(useCallback(()=>{active.current=true;return()=>{active.current=false;origin.current=undefined;};},[]));
 useEffect(()=>{if(error||origin.current===undefined)return;const previous=origin.current;origin.current=undefined;
  if(Platform.OS==='web'&&active.current)focusAttentionFeedback(document.getElementById(headingId),previous,document);
 },[error,loading,headingId]);
 return <DataState error={error} onRetry={()=>{if(Platform.OS==='web')origin.current=document.activeElement;onRetry();}}/>;
}
export function VehiclePhoto({media,service,actorId,businessId,label,compact=false,loading=false}:{media:MediaEntry|null|undefined;service:JobMediaService;actorId:string;businessId:string;label:string;compact?:boolean;loading?:boolean}){
 const [source,setSource]=useState<{key:string;uri:string}|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const mediaKey=media?actorId+':'+businessId+':'+media.id:null;
 useEffect(()=>{let live=true;setSource(null);setFailed(false);
  if(media)void service.url({actorId,businessId,jobId:media.job_id},media).then(value=>{if(live)setSource({key:mediaKey!,uri:value});}).catch(()=>{if(live)setFailed(true);});
  const subscription=AppState.addEventListener('change',state=>{if(state==='active'&&media)setAttempt(n=>n+1);});return()=>{live=false;subscription.remove();};
 },[media?.id,media?.job_id,service,actorId,businessId,attempt]);
 return <View style={styles.gap}>{media&&source?.key===mediaKey&&!failed?<Image source={{uri:source!.uri}} resizeMode="contain" style={{width:'100%',height:compact?120:220}} accessibilityLabel={'Foto principal de '+label} onError={()=>{setSource(null);setFailed(true);}}/>:<Text variant="labelSmall">{loading?'Consultando foto…':media===null?'Sin foto principal':failed?'No se pudo cargar la foto':media?'Cargando foto…':'Foto no disponible'}</Text>}
 {failed?<ActionButton icon="refresh" onPress={()=>setAttempt(n=>n+1)}>Volver a cargar foto</ActionButton>:null}</View>;
}
export function VehicleCoverPanel({scope,cover,service,mediaService,drafts,timezone,onSaved,onOpenJob}:{scope:CoverScope;cover:VehicleCover|undefined;service:VehicleCovers;mediaService:JobMediaService;drafts:CoverDrafts;timezone:string;onSaved:()=>void;onOpenJob:(id:string)=>void}){
 const [open,setOpen]=useState(false),[pending,setPending]=useState<CoverRequest|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<MediaEntry|null>(null),[clear,setClear]=useState(false),[notice,setNotice]=useState('');
 const [cursors,setCursors]=useState<(PhotoCursor|null)[]>([null]);const cursor=cursors.at(-1)??null;
 const locked=useRef(false),selectionTarget=useRef<View>(null),returnToSelection=useRef(false),hydrationVersion=useRef(0);
 const feedbackId=useId(),completionFocus=useRef<Element|null|undefined>(undefined),routeActive=useRef(false);
 useFocusEffect(useCallback(()=>{routeActive.current=true;return()=>{routeActive.current=false;completionFocus.current=undefined;};},[]));
 useEffect(()=>{if(busy||(!error&&!notice))return;const origin=completionFocus.current;completionFocus.current=undefined;if(Platform.OS==='web'&&origin!==undefined&&routeActive.current)focusAttentionFeedback(document.getElementById(feedbackId),origin,document);},[busy,error,notice,feedbackId]);
 useEffect(()=>{
  if(!returnToSelection.current||selected||clear)return;
  returnToSelection.current=false;
  if(Platform.OS==='web')selectionTarget.current?.focus();
 },[selected,clear]);
 const {actorId,businessId,vehicleId}=scope;
 const load=useCallback((signal:AbortSignal)=>open?service.options({actorId,businessId,vehicleId},cursor,signal):Promise.resolve({items:[],next_cursor:null}),[service,actorId,businessId,vehicleId,open,cursor]);
 const r=useRemoteResource(load,false,coverReadMessage);
 const hydrate=useCallback(()=>{const version=++hydrationVersion.current;setError('');setReady(false);return drafts.read({actorId,businessId,vehicleId}).then(value=>{if(version===hydrationVersion.current){setPending(value);setReady(true);}}).catch(e=>{if(version===hydrationVersion.current)setError(coverMessage(e));});},[drafts,actorId,businessId,vehicleId]);
 useEffect(()=>{void hydrate();return()=>{++hydrationVersion.current;};},[hydrate]);
 const save=async()=>{if(locked.current||!ready||!cover&&!pending||!pending&&!selected&&!clear)return;if(Platform.OS==='web')completionFocus.current=document.activeElement;locked.current=true;setBusy(true);setError('');setNotice('');let request:CoverRequest|null=null;try{
  request=pending??{business_id:businessId,vehicle_id:vehicleId,operation_key:randomUUID(),media_id:clear?null:selected!.id,expected_version:cover!.version};
  try{await drafts.write(scope,request);}catch(preparationError){let recovered:CoverRequest|null=null;try{recovered=await drafts.read(scope);}catch{/* Preserve this attempt until local storage can be checked. */}setPending(recovered??request);throw preparationError;}setPending(request);await service.write(scope,request);let cleared=false;try{cleared=await drafts.clear(scope,request.operation_key);}catch{/* The cover is confirmed; reread the local selection. */}if(!cleared){setReady(false);setError('La foto se actualizó, pero no se pudo confirmar el estado de la selección local. Vuelve a consultar.');onSaved();return;}setPending(null);setSelected(null);setClear(false);setOpen(false);setNotice('Foto principal actualizada.');onSaved();
 }catch(e){
  if(e instanceof ItemError&&e.code==='OPERATION_PENDING'){setReady(false);setError('Hay otra selección pendiente. Vuelve a consultar antes de cambiar la foto.');return;}
  if(e instanceof ItemError&&['VERSION_CONFLICT','REFERENCE_UNAVAILABLE','VALIDATION_ERROR'].includes(e.code)&&!(e.code==='VALIDATION_ERROR'&&pending)){try{if(!request||!await drafts.clear(scope,request.operation_key)){setReady(false);setError('La selección local cambió. Vuelve a consultar antes de continuar.');return;}setPending(null);setSelected(null);setClear(false);onSaved();r.retry();}catch{setError(coverMessage(new ItemError('STORAGE_ERROR')));return;}}
  setError(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&pending?'No se pudo confirmar el intento anterior. Consérvalo y contacta a soporte antes de cambiar la foto.':coverMessage(e));
 }finally{locked.current=false;setBusy(false);}};
 return <View style={styles.gap}><Text variant="titleSmall">Foto principal</Text>
  {busy?<Text>Guardando selección…</Text>:null}
  <View nativeID={feedbackId} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState error={error} loading={!ready&&!error} onRetry={!ready?()=>void hydrate():undefined}/>{notice?<Text accessibilityLiveRegion="polite">{notice}</Text>:null}</View>
  {pending&&ready?<><Text>Hay una selección pendiente. Reintenta los mismos datos; no se subirá otro archivo.</Text><PendingTabWarning/><ActionButton mode="contained" loading={busy} onPress={()=>void save()}>Reintentar foto principal</ActionButton></>:cover&&ready?<>
   <ActionButton icon="image" touchableRef={selectionTarget as React.RefObject<View>} disabled={busy} onPress={()=>{setOpen(v=>!v);setSelected(null);setClear(false);}}>{open?'Cerrar selección':'Elegir foto guardada'}</ActionButton>
   {cover.media?<ActionButton disabled={busy} onPress={()=>{setClear(true);setSelected(null);}}>Quitar foto principal</ActionButton>:null}
   {open?<>
    <Text>Fotos listas de los trabajos de esta ficha · Página {cursors.length}</Text><DataState error={r.error} loading={r.loading} onRetry={r.retry}/>
    {!r.loading&&!r.error&&r.data?.items.length===0?<Text>No hay fotos en esta página. Abre un trabajo y agrega una desde Fotos y videos.</Text>:null}
    {!r.loading&&!r.error?r.data?.items.map(e=><RecordRow key={e.id} title={workshopDate(e.created_at,timezone)}><ActionButton accessibilityLabel={'Elegir foto · '+workshopDate(e.created_at,timezone)} disabled={busy} mode={selected?.id===e.id?'contained-tonal':'outlined'} onPress={()=>{setSelected(e);setClear(false);}}>Elegir foto</ActionButton><ActionButton disabled={busy} onPress={()=>onOpenJob(e.job_id)}>Ver trabajo de origen</ActionButton></RecordRow>):null}
    <View style={styles.row}>{cursors.length>1?<ActionButton disabled={busy} onPress={()=>{setSelected(null);setCursors(c=>c.slice(0,-1));}}>Anterior</ActionButton>:null}{!r.loading&&!r.error&&r.data?.next_cursor?<ActionButton disabled={busy} onPress={()=>{setSelected(null);setCursors(c=>[...c,r.data!.next_cursor]);}}>Más fotos</ActionButton>:null}</View>
   </>:null}
   {selected||clear?<>
    {selected?<VehiclePhoto media={selected} service={mediaService} actorId={actorId} businessId={businessId} label="esta ficha"/>:<Text>Se quitará la foto principal, sin borrar el adjunto del trabajo.</Text>}
    <ActionButton mode="contained" loading={busy} onPress={()=>void save()}>{clear?'Confirmar quitar foto principal':'Usar como foto principal'}</ActionButton>
    <ActionButton disabled={busy} onPress={()=>{returnToSelection.current=true;setSelected(null);setClear(false);}}>Conservar foto actual</ActionButton>
   </>:null}
  </>:null}
 </View>;
}
