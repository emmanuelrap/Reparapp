import {useEffect,useRef,useState} from 'react';
import {Text} from 'react-native-paper';
import {readPeriod,periodDocument,type PeriodReport} from '../data/period-report';
import type {JobEstimates} from '../data/job-estimates';
import type {WorkshopReader} from '../data/workshop-read';
import {documentPdf} from '../data/document-pdf';
import {createDocumentRuntime} from '../data/document-runtime';
import {workshopDay} from '../domain/job-followup';
import {ItemError,money} from '../domain/job-items';
import {ActionButton} from './components';
import {Section} from './shared';
import {FieldInput,FormFields,RecordRow} from './forms';
import {InfoHint} from './secondary-feedback';
export function PeriodReportPanel({service,reader,actorId,businessId,timezone}:{service:JobEstimates;reader:WorkshopReader;actorId:string;businessId:string;timezone:string}){
 const today=workshopDay(new Date(),timezone),[open,setOpen]=useState(false),[from,setFrom]=useState(today.slice(0,8)+'01'),[to,setTo]=useState(today),[data,setData]=useState<PeriodReport|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[result,setResult]=useState('');
 const lock=useRef(false),active=useRef(true),controller=useRef<AbortController|null>(null);useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);
 const run=async(pdf=false)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setField('');setResult('');const abort=new AbortController();controller.current=abort;let reportLoaded=false;
  try{const scope={actorId,businessId},r=await readPeriod(service,scope,from,to,abort.signal);if(!active.current)return;setData(r);reportLoaded=true;
   if(pdf){const file=await documentPdf(periodDocument(r)),access=await reader.access(actorId,abort.signal);if(!active.current||abort.signal.aborted||!access.workshops.some(w=>w.id===businessId&&w.role==='owner'))throw new ItemError('ACCESS_DENIED');const saved=await createDocumentRuntime().save({...scope,jobId:businessId},file);if(active.current)setResult(saved==='download_requested'?'Descarga solicitada. Guarda este reporte en un lugar privado.':'Revisa el selector del dispositivo; el guardado no está confirmado.');}
  }catch(e){if(active.current){if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'){setField(e.field??'to');setError('Usa fechas válidas AAAA-MM-DD, en orden y con máximo 366 días.');}else{const accessDenied=e instanceof ItemError&&e.code==='ACCESS_DENIED',setupRequired=e instanceof ItemError&&e.code==='SETUP_REQUIRED';if(!pdf||!reportLoaded||accessDenied||setupRequired)setData(null);setError(setupRequired?'Los reportes por periodo aún no están disponibles. Contacta a soporte.':accessDenied?'Solo el propietario activo puede consultar este reporte.':pdf&&reportLoaded&&e instanceof ItemError&&e.code==='PDF_TEXT_UNSUPPORTED'?'El PDF no admite algunos caracteres. Revisa los nombres y unidades de los servicios; el reporte sigue disponible.':pdf&&reportLoaded?'No se confirmó la preparación o el guardado del PDF. El reporte sigue disponible.':'No se pudo consultar el reporte. Reintenta.');}}}finally{lock.current=false;if(active.current)setBusy(false);}
 };
 const change=(value:string,which:'from'|'to')=>{which==='from'?setFrom(value):setTo(value);setData(null);setResult('');setError('');setField('');};
 return <Section title="Reportes por periodo"><ActionButton icon="calendar-range" onPress={()=>setOpen(!open)} accessibilityState={{expanded:open}}>{open?'Ocultar reporte':'Consultar periodo'}</ActionButton>{open?<>
  <FormFields>
   <FieldInput label="Desde (AAAA-MM-DD)" helper="Año-mes-día. Ejemplo: 2026-10-01." value={from} onChangeText={v=>change(v,'from')} maxLength={10} message={field==='from'?error:undefined} editable={!busy}/>
   <FieldInput label="Hasta (AAAA-MM-DD)" helper="Incluye este día; máximo 366 días por consulta." value={to} onChangeText={v=>change(v,'to')} maxLength={10} message={field==='to'?error:undefined} editable={!busy}/>
  </FormFields>
  <ActionButton loading={busy} disabled={busy} onPress={()=>void run()}>Consultar reporte</ActionButton>{error&&!field?<Text accessibilityRole="alert">{error}</Text>:null}
  {data?<>
   <RecordRow title="Periodo consultado"><Text>{data.from} a {data.to}</Text><Text variant="bodySmall">Zona horaria: {data.timezone}</Text></RecordRow>
   <RecordRow title="Pagos netos registrados"><Text variant="titleLarge">{money(data.net_payments_cents)}</Text></RecordRow>
   <RecordRow title="Actividad del periodo"><Text>Trabajos recibidos: {data.received_jobs}</Text><Text>Con terminación registrada: {data.completed_jobs}</Text></RecordRow>
   <RecordRow title="Saldo actual de trabajos recibidos en el periodo"><Text variant="titleLarge">{money(data.cohort_balance_cents)}</Text><Text>Sin total definido: {data.cohort_without_total}</Text></RecordRow>
   <Text variant="titleSmall" accessibilityRole="header">Servicios realizados</Text>
   <InfoHint>En trabajos recibidos en el periodo; hasta 20 servicios.</InfoHint>
   {data.services.length?data.services.map(s=><RecordRow key={JSON.stringify([s.name,s.unit])} title={s.name}><Text>{s.jobs} {s.jobs===1?'trabajo':'trabajos'} · cantidad {s.quantity_milli/1000} {s.unit}</Text></RecordRow>):<Text>Sin servicios realizados en esos trabajos.</Text>}
   <InfoHint>Los pagos netos descuentan anulaciones en la fecha original del pago; no son ganancias. Saldo y servicios muestran el estado actual y excluyen cancelados. La terminación se cuenta una vez por trabajo en el periodo.</InfoHint>
   <ActionButton icon="file-pdf-box" disabled={busy} onPress={()=>void run(true)}>PDF privado del reporte</ActionButton>
  </>:null}
  {result?<Text accessibilityLiveRegion="polite">{result}</Text>:null}
 </>:null}</Section>;
}
