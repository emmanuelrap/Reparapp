import { Accordion } from './Accordion';
import {AttentionReadState} from './AttentionReadState';
import {assetLabel} from '../domain/repair-sectors';
import {useCallback,useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {FlatList,Platform,View} from 'react-native';
import {List,Text,useTheme} from 'react-native-paper';
import {RecordAction} from './forms';
import {SearchInput} from './SearchInput';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {WorkshopReader} from '../data/workshop-read';
import type {CustomerRecords} from '../data/customer-records';
import type {RecordDrafts} from '../data/record-drafts';
import type {Customer,Vehicle} from '../domain/types';
import {ActionButton,DataState} from './components';
import {SectionHeading} from './workspace';
import {WorkMasthead,WorkReveal,WorkSurface} from './work-surfaces';
import {useRouteHeading} from './useRouteHeading';
import {Page,Section,styles} from './shared';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
import {RecordEditor} from './RecordEditor';
import {useCoverBatch,VehiclePhoto,VehicleCoverPanel,PhotoQueryState} from './VehiclePhoto';
import type {VehicleCovers,CoverDrafts} from '../data/vehicle-cover';
import type {JobMediaService} from '../data/job-media';
export function CustomersScreen({reader,actorId,businessId,onOpen}:{reader:WorkshopReader;actorId:string;businessId:string;onOpen:(id:string)=>void}){
 const headingId=useRouteHeading();
  const searchInput=useRef<ComponentRef<typeof SearchInput>>(null);
 const clearSearch=()=>{setSearch('');if(Platform.OS==='web')searchInput.current?.focus();};
 const [search,setSearch]=useState(''),[term,setTerm]=useState('');
  useEffect(()=>{const timer=setTimeout(()=>setTerm(search),300);return()=>clearTimeout(timer);},[search]);
  const load=useCallback((signal:AbortSignal)=>reader.customers(actorId,businessId,term,signal),[reader,actorId,businessId,term]);
  const r=useRemoteResource(load);useRefreshOnFocus(r.retry);const theme=useTheme();
  return <SafeAreaView edges={['left','right','bottom']} style={{flex:1,backgroundColor:theme.colors.background}}><FlatList data={r.loading||r.error||search!==term?[]:r.data?.items??[]} keyExtractor={i=>i.id} contentContainerStyle={[styles.content,styles.workspace]}
    refreshing={r.loading} onRefresh={r.retry} ListHeaderComponent={<View style={styles.gap}>
      <WorkMasthead label="DIRECTORIO"><SectionHeading title="Clientes y equipos" headingId={headingId} prominent subtitle="Consulta fichas y su historial de trabajos."/></WorkMasthead>
      <WorkSurface><SearchInput ref={searchInput} placeholder="Nombre o teléfono" accessibilityLabel="Buscar clientes por nombre o teléfono" clearAccessibilityLabel="Limpiar búsqueda de clientes" value={search} onChangeText={setSearch} maxLength={200} returnKeyType="search"/></WorkSurface>
      <AttentionReadState headingId={headingId} error={r.error} loading={r.loading||search!==term} onRetry={r.retry}/>
      {!r.loading&&!r.error&&search===term&&r.data?.truncated?<Text>Hay más coincidencias. Escribe un nombre o teléfono más específico.</Text>:null}
    </View>}
    ItemSeparatorComponent={()=> <View style={styles.separator}/>}
    renderItem={({item})=><RecordAction label={item.name} description={item.phone??'Sin teléfono registrado'} accessibilityLabel={`Ver cliente y equipos: ${item.name}. ${item.phone??'Sin teléfono registrado'}`} onPress={()=>onOpen(item.id)}/>}
    ListEmptyComponent={!r.loading&&!r.error&&search===term?<View style={styles.gap}><DataState empty={term.trim()?'No hay clientes que coincidan con tu búsqueda.':'Aún no hay clientes registrados. Se crean al recibir un trabajo.'}/>{term.trim()?<ActionButton onPress={clearSearch}>Limpiar búsqueda</ActionButton>:null}</View>:null}/></SafeAreaView>;
}
export function CustomerProfileScreen({reader,service,drafts,actorId,businessId,customerId,onHistory,coverService,coverDrafts,mediaService,onOpenJob,timezone}:{reader:WorkshopReader;service:CustomerRecords;drafts:RecordDrafts;actorId:string;businessId:string;customerId:string;onHistory:(vehicleId?:string)=>void;coverService:VehicleCovers;coverDrafts:CoverDrafts;mediaService:JobMediaService;onOpenJob:(jobId:string)=>void;timezone:string}){
  const load=useCallback(async(signal:AbortSignal)=>{const [customer,vehicles]=await Promise.all([reader.customer(actorId,businessId,customerId,signal),reader.vehicles(actorId,businessId,'',signal,customerId)]);return {customer,vehicles};},[reader,actorId,businessId,customerId]);
  const r=useRemoteResource(load);useRefreshOnFocus(r.retry);
  const covers=useCoverBatch(coverService,actorId,businessId,r.data?.vehicles.items.map(v=>v.id)??[]);
  const [editing,setEditing]=useState<{kind:'customer'|'vehicle';entry:Customer|Vehicle}|null>(null);
  const headingId=useRouteHeading(),previousEditing=useRef(editing);
  useEffect(()=>{if(previousEditing.current!==editing&&Platform.OS==='web')document.getElementById(headingId)?.focus();previousEditing.current=editing;},[editing,headingId]);
  const scope=useMemo(()=>editing?{actorId,businessId,kind:editing.kind,recordId:editing.entry.id}:null,[actorId,businessId,editing]);
  if(editing&&scope)return <Page><RecordEditor key={editing.entry.id} headingId={headingId} entry={editing.entry} scope={scope} service={service} drafts={drafts} onSaved={r.retry} onClose={()=>setEditing(null)}/></Page>;
  const data=r.loading||r.error?undefined:r.data;
  return <Page><WorkMasthead label="FICHA DEL CLIENTE"><SectionHeading headingId={headingId} title={data?.customer.name??"Ficha del cliente"} prominent /></WorkMasthead><AttentionReadState headingId={headingId} error={r.error} loading={r.loading} onRetry={r.retry}/>{data?<>
    <WorkReveal><WorkSurface style={styles.gap}><SectionHeading title="Contacto del cliente"/><Text variant="bodyLarge">Teléfono: {data.customer.phone??'Sin registrar'}</Text><Text variant="bodyLarge">Domicilio: {data.customer.address??'Sin registrar'}</Text>
      {data.customer.internal_note?<Accordion title="Nota interna del cliente" titleNumberOfLines={0}><Text variant="bodyLarge">{data.customer.internal_note}</Text></Accordion>:null}
      <View style={styles.row}><ActionButton icon="history" accessibilityLabel={`Ver todos los trabajos de ${data.customer.name}`} onPress={()=>onHistory()}>Ver trabajos</ActionButton>
      <ActionButton icon="pencil" onPress={()=>setEditing({kind:'customer',entry:data.customer})}>Editar cliente</ActionButton></View>
    </WorkSurface></WorkReveal>
    <SectionHeading title="Equipos y vehículos" subtitle={`${data.vehicles.items.length}${data.vehicles.truncated?'+':''} ${data.vehicles.items.length===1?'ficha asociada':'fichas asociadas'}`}/><PhotoQueryState error={covers.error} loading={covers.loading} onRetry={covers.retry} headingId={headingId}/>
    {data.vehicles.truncated?<Text variant="bodySmall">Se muestran las primeras 50 fichas. Consulta al administrador para revisar el resto.</Text>:null}
    {data.vehicles.items.length===0?<Text variant="bodySmall">Este cliente no tiene equipos o vehículos activos registrados.</Text>:null}
    {data.vehicles.items.map(v=><Section key={v.id} title={v.description}><VehiclePhoto media={covers.cover(v.id)?.media} loading={covers.loading} service={mediaService} actorId={actorId} businessId={businessId} label={v.description}/><Text variant="bodySmall">{[assetLabel(v),v.brand,v.model,v.plate,v.serial_number].filter(Boolean).join(' · ')||'Sin datos adicionales'}</Text>
      {v.internal_note?<Accordion title="Nota interna de la ficha" titleNumberOfLines={0}><Text variant="bodyLarge">{v.internal_note}</Text></Accordion>:null}
      <View style={styles.row}><ActionButton icon="history" accessibilityLabel={`Ver trabajos de ${v.description}`} onPress={()=>onHistory(v.id)}>Ver trabajos</ActionButton>
      <ActionButton icon="pencil" accessibilityLabel={`Editar ${assetLabel(v).toLowerCase()}: ${v.description}`} onPress={()=>setEditing({kind:'vehicle',entry:v})}>Editar ficha</ActionButton></View>
      <VehicleCoverPanel scope={{actorId,businessId,vehicleId:v.id}} cover={covers.cover(v.id)} service={coverService} mediaService={mediaService} drafts={coverDrafts} timezone={timezone} onSaved={covers.retry} onOpenJob={onOpenJob}/>
    </Section>)}
  </>:null}</Page>;
}
