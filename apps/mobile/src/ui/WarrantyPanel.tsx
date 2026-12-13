import { Accordion } from './Accordion';
import {useEffect,useRef,useState} from 'react';
import {AppState,View} from 'react-native';
import {List,Text} from 'react-native-paper';
import {workshopDay} from '../domain/job-followup';
import {warrantyDates,warrantyDateLabel,warrantyStatusLabels,type WarrantyStatus} from '../domain/job-warranties';
import type {JobItem} from '../domain/job-items';
import {ActionButton} from './components';
import {SelectionButton} from './SelectionButton';
import {Section,styles} from './shared';
import {RecordRow} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';

function useWarrantyDay(timezone:string){
 const [now,setNow]=useState(()=>new Date());
 useEffect(()=>{const update=()=>setNow(new Date());const timer=setInterval(update,60000);
  const state=AppState.addEventListener('change',s=>{if(s==='active')update();});
  return ()=>{clearInterval(timer);state.remove();};
 },[timezone]);
 try{return workshopDay(now,timezone);}catch{return '';}
}
const reasons:Partial<Record<WarrantyStatus,string>>={unspecified:'No hay duración ni condiciones registradas. Esto no significa que no exista garantía.',pending_duration:'Registra la duración para calcular la fecha límite.',zero_months:'No se calcula un periodo positivo. Revisa las condiciones registradas.',delivery_unavailable:'Actualiza Seguimiento para confirmar la entrega; no se supone que siga pendiente.',pending_start:'Falta la fecha de inicio. No se usa la recepción, estimación o terminación como sustituto.',pending_service:'El servicio sigue solicitado. Entregar el trabajo no lo marca realizado.',needs_review:'Revisa fechas y duración. No se calcula con fechas futuras, inválidas o fuera del rango disponible.'};
export function WarrantyPanel({items,available,timezone,deliveredOn,deliveryReady,cancelled=false}:{items:JobItem[];available:boolean;timezone:string;deliveredOn:string|null;deliveryReady:boolean;cancelled?:boolean}){
 const today=useWarrantyDay(timezone),[kind,setKind]=useState<'all'|'service'|'material'>('all'),[page,setPage]=useState(0);
 const allButton=useRef<{focus:()=>void}>(null);
 const rows=items.filter(i=>kind==='all'||i.kind===kind).map(item=>({item,dates:warrantyDates(item,{today,deliveredOn,deliveryReady})}));
 const last=Math.max(0,Math.ceil(rows.length/10)-1),currentPage=Math.min(page,last),visible=rows.slice(currentPage*10,currentPage*10+10);
 const expired=rows.filter(r=>r.dates.status==='expired').length,ending=rows.filter(r=>r.dates.status==='expires_today').length;
 return <Section title="Garantías">
  {!available?<Text>Consulta o actualiza los servicios e insumos para ver sus garantías actuales.</Text>:<>
   <InfoHint>Fechas según las condiciones guardadas en este trabajo. El plazo no decide si una reclamación está cubierta.</InfoHint>
   {cancelled?<Text>Trabajo cancelado: revisa los antecedentes y condiciones. La cancelación no decide la cobertura.</Text>:null}
   {!items.length?<Text>Aún no hay servicios ni insumos registrados para consultar sus garantías. Los conceptos se consultan en Trabajo.</Text>:<Accordion title={`Consultar garantías · ${items.length} ${items.length===1?'concepto':'conceptos'}`} titleNumberOfLines={0} accessibilityLabel="Consultar garantías del trabajo">
    <View style={styles.row}>{(['all','service','material'] as const).map(k=><SelectionButton key={k} selected={kind===k} onPress={()=>{setKind(k);setPage(0);}} buttonRef={k==='all'?allButton:undefined} label={k==='all'?'Todas':k==='service'?'Mano de obra':'Piezas e insumos'} />)}</View>
    {today?<Text>Fecha del negocio: {warrantyDateLabel(today)} · {expired} plazos vencidos · {ending} vencen hoy</Text>:<Text>No se pudo determinar la fecha del negocio; revisa la zona horaria.</Text>}
    {!rows.length?<View style={styles.gap}><Text>No hay conceptos registrados en este grupo.</Text><ActionButton onPress={()=>{setKind('all');setPage(0);allButton.current?.focus();}}>Ver todas las garantías</ActionButton></View>:null}
    {visible.map(({item,dates})=><RecordRow key={item.id} title={item.name}>
     <Text variant="bodySmall">{item.kind==='service'?'Mano de obra · Negocio':'Componente · Tienda'}</Text>
     <StateLabel icon="shield-outline" label={warrantyStatusLabels[dates.status]}/>
     <Text>Duración: {item.warranty_months===null?'Sin especificar':`${item.warranty_months} meses`}</Text>
     <Text>Inicio: {dates.start?warrantyDateLabel(dates.start):'Pendiente'}</Text>
     {dates.expiresOn?<Text>Fecha límite calculada: {warrantyDateLabel(dates.expiresOn)}{dates.daysRemaining!>0?` · Faltan ${dates.daysRemaining} días`:dates.daysRemaining===0?' · Último día del plazo':` · Vencido hace ${Math.abs(dates.daysRemaining!)} días`}</Text>:null}
     {reasons[dates.status]?<Text>{reasons[dates.status]}</Text>:null}
     {dates.missing.length?<Text>Por completar: {dates.missing.join(', ')}.</Text>:null}
     <Accordion title="Ver condiciones" accessibilityLabel={`Ver condiciones de garantía de ${item.name}`}>
      <View style={styles.gap}>
      {item.kind==='material'?<><Text>Tienda registrada: {item.store_name??'Sin especificar'}</Text><Text>Compra: {item.purchased_on?warrantyDateLabel(item.purchased_on):'Fecha pendiente'} · Cantidad: {item.quantity_milli/1000} {item.unit}</Text></>:null}
      <Text>Cubre: {item.warranty_coverage??'Sin especificar; revisar con quien ofrece la garantía.'}</Text>
      <Text>Condiciones / exclusiones: {item.warranty_exclusions??'Sin especificar.'}</Text>
      </View>
     </Accordion>
    </RecordRow>)}
    {rows.length>10?<View style={styles.row}><Text>Página {currentPage+1} de {last+1}</Text>{currentPage>0?<ActionButton onPress={()=>setPage(currentPage-1)}>Garantías anteriores</ActionButton>:null}{currentPage<last?<ActionButton onPress={()=>setPage(currentPage+1)}>Siguientes garantías</ActionButton>:null}</View>:null}
   </Accordion>}
  </>}
 </Section>;
}
