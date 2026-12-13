import { Dialog } from './AppDialog';
import {useCallback,useEffect,useRef,useState} from 'react';
import { Portal, Text } from 'react-native-paper';
import type {BusinessReport} from '../data/business-report';
import {createExportRuntime} from '../data/export-runtime';
import {estimateMoney} from '../data/job-estimates';
import {ItemError} from '../domain/job-items';
import {ActionButton,DataState,workshopDate} from './components';
import {Section} from './shared';
import {RecordRow} from './forms';
import {InfoHint} from './secondary-feedback';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
type Props={service:BusinessReport;actorId:string;businessId:string;owner:boolean;timezone:string};
function reportError(e:unknown){return e instanceof ItemError&&e.code==='SETUP_REQUIRED'?'El resumen ampliado aún no está disponible. Contacta a soporte.':'No se pudo consultar el resumen. Actualiza para obtener información vigente.';}
export function BusinessReportPanel(props:Props){const [open,setOpen]=useState(false);return <Section title="Resumen y copia de registros"><ActionButton icon="chart-box-outline" onPress={()=>setOpen(!open)} accessibilityState={{expanded:open}}>{open?'Ocultar resumen':'Consultar resumen del negocio'}</ActionButton>{open?<Report {...props}/>:null}</Section>;}
function Report({service,actorId,businessId,owner,timezone}:Props){
 const load=useCallback((signal:AbortSignal)=>service.summary({actorId,businessId},signal),[service,actorId,businessId]);
 const resource=useRemoteResource(load,false,reportError),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState('');
 useRefreshOnFocus(resource.retry);
 const generation=useRef(0);useEffect(()=>{setBusy(false);setConfirm(false);setError('');setResult('');return()=>{generation.current++;};},[actorId,businessId,owner,service]);
 const exportRecords=async()=>{if(busy)return;const requestGeneration=generation.current;setBusy(true);setError('');setResult('');try{const data=await service.export({actorId,businessId});if(requestGeneration!==generation.current)return;const outcome=await createExportRuntime().save(data);if(requestGeneration!==generation.current)return;setResult(outcome==='download_requested'?'Descarga solicitada. Revisa la carpeta de descargas y conserva el archivo en un lugar privado.':'Se abrió el selector para guardar o compartir. Comprueba dónde quedó el archivo; no se confirma su entrega.');setConfirm(false);}catch(e){if(requestGeneration===generation.current)setError(e instanceof ItemError&&e.code==='EXPORT_TOO_LARGE'?'El conjunto excede el límite de exportación. No se generó una copia parcial.':e instanceof ItemError&&e.code==='ACCESS_DENIED'?'Solo el propietario activo puede exportar estos registros.':'No se confirmó la exportación. Reintenta; no se cambia ningún registro.');}finally{if(requestGeneration===generation.current)setBusy(false);}};
 const d=resource.data;
 return <>
  <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
  {d?<>
   <Text variant="bodySmall">Consulta: {workshopDate(d.as_of,timezone)}</Text>
   <RecordRow title="Saldo registrado con precios definidos"><Text variant="titleLarge">{estimateMoney(d.balance_cents)}</Text></RecordRow>
   <RecordRow title="Trabajos"><Text>Trabajos con saldo: {d.jobs_with_balance}</Text><Text>Trabajos con precios pendientes: {d.jobs_without_total}</Text></RecordRow>
   <RecordRow title="Entregas"><Text>Entregas estimadas de hoy a los próximos 7 días: {d.due_soon}</Text><Text>Trabajos vencidos sin terminar: {d.overdue}</Text></RecordRow>
   <RecordRow title="Pendientes de atención"><Text>Reclamaciones abiertas: {d.open_claims}</Text><Text>Presupuestos pendientes: {d.pending_estimates}</Text></RecordRow>
   <InfoHint>El saldo usa conceptos actuales, incluso solicitados; no un presupuesto aceptado. Se excluyen cancelados. Sin conceptos o con precios pendientes, no se presume cero.</InfoHint>
   <ActionButton icon="refresh" onPress={resource.retry}>Actualizar resumen</ActionButton>
  </>:null}
  {error&&!confirm?<Text accessibilityRole="alert">{error}</Text>:null}{result?<Text accessibilityLiveRegion="polite">{result}</Text>:null}
  {owner?<ActionButton icon="download" accessibilityLabel="Exportar copia privada de registros" disabled={busy||resource.loading||!!resource.error} onPress={()=>setConfirm(true)}>Exportar copia privada</ActionButton>:<Text>Solo el propietario puede exportar los registros.</Text>}
  <Portal><Dialog visible={confirm} onDismiss={()=>{if(!busy)setConfirm(false);}}><Dialog.Title>Guardar copia privada</Dialog.Title><Dialog.Content><Text variant="bodySmall">Incluye clientes, teléfonos, notas internas, conceptos, pagos, reclamaciones y presupuestos. No la compartas con clientes ni la guardes en un equipo público.</Text><Text variant="bodySmall">No incluye cuentas de acceso, archivos, configuración completa ni todos los historiales. No sirve para restaurar Supabase. No se cambia ningún registro.</Text><DataState error={error}/></Dialog.Content><Dialog.Actions><ActionButton disabled={busy} onPress={()=>setConfirm(false)}>Volver</ActionButton><ActionButton loading={busy} onPress={()=>void exportRecords()}>Guardar copia JSON</ActionButton></Dialog.Actions></Dialog></Portal>
 </>;
}
