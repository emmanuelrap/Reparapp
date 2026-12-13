import {WorkMasthead} from './work-surfaces';
import {PendingTabWarning} from './PendingTabWarning';
import {useEffect,useId,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {Text} from 'react-native-paper';
import { FieldFeedback as HelperText,FieldInput,FormFields} from './forms';
import {SectionHeading} from './workspace';
import {randomUUID} from 'expo-crypto';
import {normalizeOwnerSetup,setupError,type OwnerSetup} from '../domain/business-setup';
import type {RepairSector} from '../domain/repair-sectors';
import {ItemError} from '../domain/job-items';
import type {BusinessSetupService,SetupJournal} from '../data/business-setup';
import {RepairSectorPicker} from './RepairSectorPicker';import {ActionButton,DataState} from './components';import {Page} from './shared';
import {TimezonePicker} from './TimezonePicker';
export function OwnerSetupScreen({actorId,service,journal,onDone,onClose}:{actorId:string;service:BusinessSetupService;journal:SetupJournal<OwnerSetup>;onDone:()=>void;onClose:()=>void}){
 const headingId=useId();
 useEffect(()=>{if(Platform.OS==='web')document.getElementById(headingId)?.focus();},[headingId]);
 const [name,setName]=useState(''),[username,setUsername]=useState(''),[businessName,setBusinessName]=useState(''),[sector,setSector]=useState<RepairSector|null>(null),[timezone,setTimezone]=useState('America/Mazatlan');
 const [phone,setPhone]=useState('');
 const [contactPending,setContactPending]=useState(false);
 const [pending,setPending]=useState<OwnerSetup|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[attempt,setAttempt]=useState(0);const lock=useRef(false);
 useEffect(()=>{let active=true;setReady(false);void journal.read(actorId).then(r=>{if(!active)return;setPending(r);if(r){setName(r.name);setUsername(r.username??'');setBusinessName(r.business_name);setSector(r.sector);setTimezone(r.timezone);setPhone(r.contact_phone??'');}setReady(true);setError('');}).catch(e=>{if(active)setError(setupError(e));});return()=>{active=false;};},[journal,actorId,attempt]);
 const save=async()=>{if(lock.current||!ready)return;lock.current=true;setBusy(true);setError('');setField('');let r:OwnerSetup|null=pending;
 try{r=r??normalizeOwnerSetup({operation_key:randomUUID(),name,username:username||null,business_name:businessName,sector:sector!,timezone,contact_phone:phone||null});try{await journal.write(actorId,r);}catch(preparationError){
  let recovered:OwnerSetup|null=null;try{recovered=await journal.read(actorId);}catch{}
  const held=recovered??r;setPending(held);
  if(recovered){setName(held.name);setUsername(held.username??'');setBusinessName(held.business_name);setSector(held.sector);setTimezone(held.timezone);setPhone(held.contact_phone??'');}
  throw preparationError;
 }setPending(r);await service.complete(actorId,r);await journal.clear(actorId,r.operation_key);onDone();}
 catch(e){if(e instanceof ItemError&&e.code==='CONTACT_PENDING')setContactPending(true);if(pending&&e instanceof ItemError&&['VALIDATION_ERROR','EMAIL_UNCONFIRMED','SETUP_REQUIRED'].includes(e.code)){setError('No se pudo confirmar el intento anterior. Consérvalo y contacta a soporte antes de crear otro negocio.');return;}if(e instanceof ItemError&&['VALIDATION_ERROR','USERNAME_TAKEN','EMAIL_UNCONFIRMED','OWNER_EXISTS','SETUP_REQUIRED'].includes(e.code)){if(r){try{await journal.clear(actorId,r.operation_key);setPending(null);}catch{setError(setupError(new ItemError('STORAGE_ERROR')));return;}}if(e.code==='VALIDATION_ERROR'||e.code==='USERNAME_TAKEN'){setField(e.field??(e.code==='USERNAME_TAKEN'?'username':'sector'));setValidationAttempt(v=>v+1);return;}}setError(setupError(e));}finally{lock.current=false;setBusy(false);}};
 const [validationAttempt,setValidationAttempt]=useState(0);
 const locked=busy||!!pending;
 return <Page><WorkMasthead label="CONFIGURACIÓN INICIAL"><SectionHeading headingId={headingId} title="Configurar mi negocio" prominent subtitle="Reparación y mantenimiento. El giro selecciona valores iniciales; servicios, precios y garantías los defines tú."/></WorkMasthead>
 <DataState loading={!ready&&!error} error={error} onRetry={!ready?()=>setAttempt(a=>a+1):undefined}/>{!ready&&error?<ActionButton onPress={onClose}>Volver</ActionButton>:null}{ready?<>
 {pending?<><Text>Guardado pendiente de confirmar. Reintenta los mismos datos: no crearemos otro negocio.</Text><PendingTabWarning/></>:null}
 <FormFields>
  <FieldInput label="Tu nombre *" validationAttempt={validationAttempt} value={name} onChangeText={v=>{setName(v);setField('');}} autoComplete="name" maxLength={200} editable={!locked} message={field==='name'?'Escribe tu nombre.':undefined}/>
  <FieldInput label="Usuario (opcional)" validationAttempt={validationAttempt} value={username} onChangeText={v=>{setUsername(v);setField('');}} autoCapitalize="none" maxLength={40} editable={!locked} message={field==='username'?'Usa entre 3 y 40 caracteres: letras minúsculas, números, punto, guion o guion bajo; debe estar disponible.':undefined}/>
 </FormFields>
 <FieldInput label="Nombre del negocio *" validationAttempt={validationAttempt} value={businessName} onChangeText={v=>{setBusinessName(v);setField('');}} maxLength={200} editable={!locked} message={field==='business_name'?'Escribe el nombre del negocio.':undefined}/>
 <FieldInput label="Teléfono del negocio (opcional)" validationAttempt={validationAttempt} value={phone} onChangeText={v=>{setPhone(v);setField('');}} keyboardType="phone-pad" autoComplete="tel" maxLength={40} editable={!locked} message={field==='contact_phone'?'Escribe un teléfono de 7 a 15 dígitos; puedes incluir +, espacios, guiones y paréntesis.':undefined} helper="Contacto del negocio. Puedes cambiarlo después en Ajustes; no es el teléfono del cliente."/>
 <RepairSectorPicker value={sector} validationAttempt={validationAttempt} onChange={value=>{setSector(value);setField('');}} locked={locked} errorMessage={field==='sector'?'Selecciona un giro de reparación o mantenimiento.':undefined}/>
 <TimezonePicker value={timezone} validationAttempt={validationAttempt} onChange={value=>{setTimezone(value);setField('');}} locked={locked} errorMessage={field==='timezone'?'Selecciona una zona horaria válida.':undefined}/><HelperText type="info">Selecciona la zona donde opera tu negocio; define sus fechas y horarios.</HelperText>
 <Text>Empiezas como propietario. Puedes invitar trabajadores desde Equipo del negocio; no hay cobros ni planes en este registro.</Text>
 <ActionButton mode="contained" loading={busy} onPress={()=>void save()}>{pending?'Reintentar configuración':'Crear mi negocio'}</ActionButton><ActionButton disabled={busy} onPress={onClose}>Volver</ActionButton>
 {contactPending&&pending?<ActionButton disabled={busy} onPress={()=>{if(lock.current)return;lock.current=true;setBusy(true);void journal.clear(actorId,pending.operation_key).then(onDone).catch(e=>setError(setupError(e))).finally(()=>{lock.current=false;setBusy(false);});}}>Entrar y revisar teléfono en Ajustes</ActionButton>:null}
 </>:null}</Page>;
}
