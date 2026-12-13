import {useCallback} from 'react';
import {Text} from 'react-native-paper';
import type {WorkshopReader} from '../data/workshop-read';
import {WorkshopReadError} from '../data/workshop-read';
import {jobFinancialText,type FinancialJobRef,type JobFinancialSummary} from '../domain/job-financial-batch';
import {useRemoteResource} from './useRemoteResource';

function financialError(error:unknown){
 return error instanceof WorkshopReadError&&error.code==='SETUP_REQUIRED'
  ?'El resumen de cobros del listado aún no está disponible. Puedes consultar Cobros dentro de cada trabajo.'
  :'No se pudo actualizar el resumen de cobros. Actualiza los trabajos para consultar sus importes vigentes.';
}
export function useJobFinancialBatch(reader:WorkshopReader,actorId:string,businessId:string,jobs:readonly FinancialJobRef[]){
 const key=JSON.stringify(jobs);
 const load=useCallback((signal:AbortSignal)=>reader.paymentSummaries(actorId,businessId,JSON.parse(key) as FinancialJobRef[],signal),[reader,actorId,businessId,key]);
 const resource=useRemoteResource(load,false,financialError);
 return {...resource,summary:(id:string)=>resource.loading||resource.error?undefined:resource.data?.find(s=>s.job_id.toLowerCase()===id.toLowerCase())};
}
export function JobFinancialLabel({summary}:{summary:JobFinancialSummary|undefined}){
 if(!summary)return null;
 const text=jobFinancialText(summary);
 return <Text variant="bodySmall">{text.label} · {text.detail}</Text>;
}
