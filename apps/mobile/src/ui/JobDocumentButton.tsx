import {useEffect,useRef,useState} from 'react';
import {Text} from 'react-native-paper';
import type {WorkshopReader} from '../data/workshop-read';
import type {JobEstimates} from '../data/job-estimates';
import type {MessageScope} from '../data/customer-message';
import {readJobDocument} from '../data/job-documents';
import {documentPdf} from '../data/document-pdf';
import {createDocumentRuntime} from '../data/document-runtime';
import {ItemError} from '../domain/job-items';
import {ActionButton} from './components';
import {RecordRow} from './forms';
type Props={reader:WorkshopReader;service?:JobEstimates;scope:MessageScope;workshop:string;kind:'recepcion'|'presupuesto'|'entrega';estimateId?:string};
export function JobDocumentButton({reader,service,scope,workshop,kind,estimateId}:Props){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');const active=useRef(true),lock=useRef(false),controller=useRef<AbortController|null>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);
 const save=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');const abort=new AbortController();controller.current=abort;
  try{const input=await readJobDocument(reader,service,scope,workshop,kind,abort.signal,estimateId),file=await documentPdf(input);
   const access=await reader.access(scope.actorId,abort.signal);if(!active.current||abort.signal.aborted||!access.workshops.some(w=>w.id===scope.businessId))throw new ItemError('ACCESS_DENIED');
   const result=await createDocumentRuntime().save(scope,file);if(active.current)setMessage(result==='download_requested'?'Descarga de PDF solicitada. Revisa tus descargas.':result==='cancelled'?'No se compartió el PDF.':'Se abrió el selector del dispositivo. Comprueba dónde guardaste el PDF; no se confirma su envío.');
  }catch(e){if(active.current)setMessage(e instanceof ItemError&&e.code==='PDF_TEXT_UNSUPPORTED'?'El texto contiene caracteres que esta fuente PDF no admite. No se generó una copia incompleta.':e instanceof ItemError&&e.code==='SUMMARY_CHANGED'?'El trabajo cambió durante la consulta. Actualiza y vuelve a generar el PDF.':e instanceof ItemError&&e.code==='DELIVERY_REQUIRED'?'Primero registra la entrega del trabajo.':'No se pudo generar el PDF. Actualiza y reintenta; no se cambió ningún registro.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 };
 return <RecordRow title={kind==='presupuesto'?'Presupuesto de esta versión':kind==='recepcion'?'Recepción':'Entrega'}>
  <Text variant="bodySmall">{kind==='presupuesto'?'Conceptos, precios y respuesta de esta versión.':kind==='recepcion'?'Cliente, equipo y motivo registrado. Usa la ficha actual.':'Conceptos, saldo y condiciones de garantía registradas.'}</Text>
  <ActionButton icon="file-pdf-box" loading={busy} disabled={busy} onPress={()=>void save()}>{kind==='presupuesto'?'PDF de esta versión':kind==='recepcion'?'PDF de recepción':'PDF de entrega'}</ActionButton>
  {message?<Text accessibilityLiveRegion="polite">{message}</Text>:null}
 </RecordRow>;
}
