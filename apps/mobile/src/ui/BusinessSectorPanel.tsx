import {PendingTabWarning} from './PendingTabWarning';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Text} from 'react-native-paper';import {randomUUID} from 'expo-crypto';
import type {BusinessSetupService,SetupJournal} from '../data/business-setup';
import {setupError,type SectorChange} from '../domain/business-setup';import {ItemError} from '../domain/job-items';
import {sectorPreset,type RepairSector} from '../domain/repair-sectors';
import {RepairSectorPicker} from './RepairSectorPicker';import {ActionButton,DataState} from './components';import {Section} from './shared';import {useRemoteResource} from './useRemoteResource';
export function BusinessSectorPanel({service,journal,actorId,businessId,owner,onSaved}:{service:BusinessSetupService;journal:SetupJournal<SectorChange>;actorId:string;businessId:string;owner:boolean;onSaved:()=>void}){
 const load=useCallback(()=>service.read(actorId,businessId),[service,actorId,businessId]);const r=useRemoteResource(load,false,setupError);
 const [pending,setPending]=useState<SectorChange|null>(null),[value,setValue]=useState<RepairSector|null>(null),[error,setError]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);const lock=useRef(false),refreshAfterRecovery=useRef(false);
 useEffect(()=>{let active=true;setReady(false);void journal.read(actorId,businessId).then(d=>{if(active){setPending(d);if(d)setValue(d.sector);setReady(true);setError('');if(!d&&refreshAfterRecovery.current){refreshAfterRecovery.current=false;onSaved();}}}).catch(e=>{if(active)setError(setupError(e));});return()=>{active=false;};},[journal,actorId,businessId,attempt]);
 const save=async()=>{if(!r.data||r.loading||r.error||!value||lock.current)return;lock.current=true;setBusy(true);setError('');let request=pending;
 try{request=request??{business_id:businessId,operation_key:randomUUID(),expected_version:r.data.version,sector:value};try{await journal.write(actorId,request,businessId);}catch(preparationError){
  let recovered:SectorChange|null=null;try{recovered=await journal.read(actorId,businessId);}catch{}
  const held=recovered??request;setPending(held);setValue(held.sector);throw preparationError;
 }setPending(request);await service.change(actorId,request);try{await journal.clear(actorId,request.operation_key,businessId);}catch{refreshAfterRecovery.current=true;setReady(false);setError('El giro se actualizó, pero no se pudo confirmar el estado local. Vuelve a consultar.');r.retry();return;}setPending(null);r.retry();onSaved();}
 catch(e){const uncertain=!!pending&&e instanceof ItemError&&['VALIDATION_ERROR','ACCESS_DENIED','SETUP_REQUIRED'].includes(e.code);if(!uncertain&&e instanceof ItemError&&['VERSION_CONFLICT','VALIDATION_ERROR','ACCESS_DENIED','SETUP_REQUIRED'].includes(e.code)&&request){try{await journal.clear(actorId,request.operation_key,businessId);setPending(null);r.retry();}catch{setError(setupError(new ItemError('STORAGE_ERROR')));return;}}setError(uncertain?'No se pudo confirmar el intento anterior. Consérvalo y contacta a soporte antes de cambiar el giro.':setupError(e));}finally{lock.current=false;setBusy(false);}};
 return <Section title="Giro del negocio"><DataState loading={r.loading||!ready&&!error} error={error||r.error} onRetry={()=>{r.retry();setAttempt(n=>n+1);}}/>
 {r.data&&ready?<><Text>Actual: {sectorPreset(r.data.sector).label}</Text><Text variant="bodyMedium">Cambia los valores iniciales para nuevas fichas. No cambia el tipo, identificación, servicios, pagos ni garantías de los registros existentes.</Text>
 {owner?<><RepairSectorPicker value={value??r.data.sector} onChange={setValue} locked={busy||!!pending||r.loading||!!r.error}/>{pending?<><Text>Hay un guardado pendiente. Reintenta sin cambiar el giro.</Text><PendingTabWarning/></>:null}<ActionButton mode="contained" loading={busy} disabled={r.loading||!!r.error||!pending&&(!value||value===r.data.sector)} onPress={()=>void save()}>{pending?'Reintentar cambio':'Guardar giro'}</ActionButton>{!pending&&(!value||value===r.data.sector)?<Text variant="bodyMedium">Selecciona un giro distinto para guardar.</Text>:null}</>:<Text>Solo el propietario puede cambiar el giro.</Text>}
 </>:null}</Section>;
}
