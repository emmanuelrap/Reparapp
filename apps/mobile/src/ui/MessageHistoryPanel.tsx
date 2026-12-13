import { Accordion } from './Accordion';
import {longTextWrap} from './text-wrap';
import {useCallback,useEffect,useState} from 'react';
import {View} from 'react-native';
import {List,Text} from 'react-native-paper';
import type {MessageHistoryService} from '../data/message-history';
import type {MessageScope} from '../data/customer-message';
import {messageHistoryError,type MessageCursor,type MessageOutcome} from '../domain/message-history';
import {ActionButton,DataState} from './components';import {Section,styles} from './shared';
import {RecordRow} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';
import {useRemoteResource,useRefreshOnFocus} from './useRemoteResource';
export const messageOutcomeLabels:Record<MessageOutcome,string>={prepared:'Preparado, sin resultado registrado',opened:'WhatsApp abierto',unconfirmed:'Resultado no confirmado',cancelled:'Compartir cancelado',downloaded:'Descarga solicitada',failed:'No se pudo abrir'};
export function MessageHistoryPanel({service,scope,revision,timezone}:{service:MessageHistoryService;scope:MessageScope;revision:number;timezone:string}){
 const [cursor,setCursor]=useState<MessageCursor|null>(null),[previous,setPrevious]=useState<(MessageCursor|null)[]>([]),[selected,setSelected]=useState<string|null>(null);
 useEffect(()=>{setCursor(null);setPrevious([]);setSelected(null);},[revision]);
 const load=useCallback((signal:AbortSignal)=>service.list(scope,cursor,signal),[service,scope.actorId,scope.businessId,scope.jobId,cursor,revision]);
 const r=useRemoteResource(load,false,messageHistoryError);useRefreshOnFocus(r.retry);
 const detailLoad=useCallback(async(signal:AbortSignal)=>selected?service.detail(scope,selected,signal):null,[service,scope.actorId,scope.businessId,scope.jobId,selected,revision]);
 const detail=useRemoteResource(detailLoad,false,messageHistoryError);
 return <Accordion title="Historial de comunicaciones">
 <View style={styles.gap}>
 <InfoHint>Preparaciones registradas por el negocio. Abrir o compartir no confirma envío, entrega ni lectura.</InfoHint>
 <ActionButton onPress={()=>{setCursor(null);setPrevious([]);r.retry();}} disabled={r.loading}>Actualizar historial</ActionButton>
 <DataState loading={r.loading} error={r.error} onRetry={r.retry} empty={r.data&&!r.data.items.length?'Aún no hay preparaciones registradas en esta página.':undefined}/>
 {r.data?.items.map(e=><RecordRow key={e.id} title={e.channel==='whatsapp'?'WhatsApp':e.channel==='file'?'Archivo':'Texto'}>
  <StateLabel icon="message-outline" label={messageOutcomeLabels[e.outcome]}/>
  <Text>{new Date(e.created_at).toLocaleString('es-MX',{timeZone:timezone})}</Text>
  <Text>Destinatario: {e.phone||'Elegido al compartir'}</Text><Text variant="bodySmall">{e.actor_user_id===scope.actorId?'Preparado por ti':'Preparado por otro integrante'}</Text>
  <ActionButton icon={selected===e.id?'chevron-up':'chevron-down'} accessibilityLabel={`Consultar preparación: ${messageOutcomeLabels[e.outcome]}`} accessibilityState={{expanded:selected===e.id}} onPress={()=>setSelected(selected===e.id?null:e.id)}>{selected===e.id?'Ocultar contenido':'Ver contenido'}</ActionButton>
 </RecordRow>)}
 {selected?<><DataState loading={detail.loading} error={detail.error} onRetry={detail.retry}/>{detail.data?.id===selected?<Section title="Contenido registrado"><Text>{messageOutcomeLabels[detail.data.outcome]}</Text><Text selectable style={longTextWrap}>{detail.data.content_text}</Text>{detail.data.artifact?<><Text>Archivo: {detail.data.artifact.name}</Text>{detail.data.artifact.page!==null?<Text>Página {detail.data.artifact.page+1} de {detail.data.artifact.total_pages}</Text>:null}{detail.data.artifact.content_text?<Text selectable style={longTextWrap}>{detail.data.artifact.content_text}</Text>:null}</>:null}</Section>:null}</>:null}
 {previous.length?<ActionButton disabled={r.loading} onPress={()=>{setCursor(previous.at(-1)??null);setPrevious(v=>v.slice(0,-1));setSelected(null);}}>Página anterior</ActionButton>:null}
 {r.data?.next_cursor?<ActionButton disabled={r.loading} onPress={()=>{setPrevious(v=>[...v,cursor]);setCursor(r.data!.next_cursor);setSelected(null);}}>Página siguiente</ActionButton>:null}
 </View></Accordion>;
}
