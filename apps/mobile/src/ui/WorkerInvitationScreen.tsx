import {PendingTabWarning} from './PendingTabWarning';
import {ConfirmationResend} from './ConfirmationResend';
import {useEffect,useRef,useState} from 'react';
import {Platform,View} from 'react-native';
import {Text} from 'react-native-paper';
import {randomUUID} from 'expo-crypto';
import type {AuthPerson} from '../data/supabase-auth';
import {AcceptanceDrafts,workerInviteInput,type AcceptanceDraft} from '../data/incoming-invite';
import type {WorkerSignup} from '../data/worker-signup';
import type {WorkerTeamService} from '../data/worker-team';
import {ItemError} from '../domain/job-items';
import {workerInvitationError,workerInvitationReadError,workerTeamError} from '../domain/worker-team';
import {accountPasswordHint} from '../domain/account-password';
import {LoginScreen} from './LoginScreen';
import {ActionButton as Button,DataState} from './components';
import {Section} from './shared';
import {AccessPage} from './access-presentation';import {FieldInput} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';
import {focusAttentionFeedback} from './attention-feedback';

export function WorkerInvitationScreen({token,person,service,drafts,signup,onCapture,onClose,signOut}:{
 token:string|null;person:AuthPerson|null;service:WorkerTeamService;drafts:AcceptanceDrafts;signup:WorkerSignup;
 onCapture:(input:string)=>Promise<unknown>;onClose:(expected?:string)=>Promise<void>;signOut:()=>Promise<void>;
}){
 const [mode,setMode]=useState<'entry'|'login'|'signup'>('entry'),[link,setLink]=useState(''),[error,setError]=useState(''),[linkError,setLinkError]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false),linkInput=useRef<{focus:()=>void}>(null);
 const capture=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setLinkError('');try{await onCapture(workerInviteInput(link));}catch(e){if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'&&e.field==='invite'){setLinkError('Pega el enlace completo que te compartió el propietario.');linkInput.current?.focus();}else setError(workerTeamError(e));}finally{lock.current=false;setBusy(false);}};
 if(token&&person)return <AcceptInvitation key={person.id} {...{token,person,service,drafts,onClose,signOut}}/>;
 if(token&&mode==='login')return <View style={{flex:1}}><Button onPress={()=>setMode('entry')}>Volver a la invitación</Button><LoginScreen disableDevelopmentFill/></View>;
 if(token&&mode==='signup')return <SignupForm signup={signup} back={()=>setMode('entry')} login={()=>setMode('login')}/>;
 return <AccessPage title="Unirme a un negocio" description="Usa la invitación que te compartió el propietario."><Section title={token?'Acceso a tu cuenta':'Tu invitación'}>
  {token?<><Text>Inicia sesión con el correo al que el propietario envió la invitación. Si no tienes cuenta, créala y confirma tu correo.</Text>
   <Button mode="contained" onPress={()=>setMode('login')}>Ya tengo cuenta</Button><Button mode="outlined" onPress={()=>setMode('signup')}>Crear mi cuenta</Button></>:
   <><Text>Pega el enlace que te compartió el propietario.</Text><FieldInput inputRef={linkInput} label="Enlace de invitación" value={link} onChangeText={value=>{setLink(value);setLinkError('');}} autoCapitalize="none" autoCorrect={false} disabled={busy} {...(Platform.OS==='web'?{blurOnSubmit:false}:{})} returnKeyType="go" submitBehavior="submit" onSubmitEditing={()=>void capture()} message={linkError}/><Button mode="contained" loading={busy} onPress={()=>void capture()}>Continuar con el enlace</Button></>}
  <DataState error={error}/><Button disabled={busy} onPress={()=>void onClose(token??undefined).catch(e=>setError(workerTeamError(e)))}>Cerrar invitación</Button>
 </Section></AccessPage>;
}

function SignupForm({signup,back,login}:{signup:WorkerSignup;back:()=>void;login:()=>void}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState(''),[field,setField]=useState('');const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const submit=async()=>{if(lock.current)return;setError('');setField('');if(password!==repeat){setField('repeat');return;}lock.current=true;setBusy(true);
  try{await signup.submit(email,password);if(alive.current){setDone(true);setPassword('');setRepeat('');}}
  catch(e){if(alive.current){if(e instanceof ItemError&&e.code==='VALIDATION_ERROR')setField(e.field??'');else setError(e instanceof ItemError&&e.code==='RATE_LIMIT'?'Espera antes de volver a solicitar el registro.':'No se confirmó el registro. Revisa tu correo o intenta iniciar sesión antes de solicitar otro.');}}
  finally{lock.current=false;if(alive.current)setBusy(false);}};
 return <AccessPage title="Crear mi cuenta" description="Usa el mismo correo al que te invitaron."><Section title={done?'Revisa tu correo':'Tu acceso personal'}>{done?<><StateLabel label="Confirmación pendiente" icon="email-outline"/><Text>Revisa tu correo para confirmar la cuenta. Si ya estaba registrada, inicia sesión.</Text><InfoHint>El registro no concede acceso al negocio: después aceptarás la invitación.</InfoHint><ConfirmationResend signup={signup} email={email}/><Button mode="contained" onPress={login}>Iniciar sesión</Button></>:<>
  <FieldInput label="Correo de la invitación" value={email} onChangeText={value=>{setEmail(value);if(field==='email')setField('');}} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" disabled={busy} message={field==='email'?'Escribe un correo válido.':undefined}/>
  <FieldInput label="Contraseña" value={password} onChangeText={value=>{setPassword(value);if(field==='password'||field==='repeat')setField('');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" disabled={busy} message={field==='password'?accountPasswordHint:undefined} helper={accountPasswordHint}/>
  <FieldInput label="Repetir contraseña" value={repeat} onChangeText={value=>{setRepeat(value);if(field==='repeat')setField('');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" disabled={busy} message={field==='repeat'?'Las contraseñas no coinciden.':undefined}/>
  <Button mode="contained" loading={busy} onPress={()=>void submit()}>Crear cuenta</Button><DataState error={error}/></>}
  <Button disabled={busy} onPress={back}>Volver</Button></Section></AccessPage>;
}

function AcceptInvitation({token,person,service,drafts,onClose,signOut}:{token:string;person:AuthPerson;service:WorkerTeamService;drafts:AcceptanceDrafts;onClose:(expected?:string)=>Promise<void>;signOut:()=>Promise<void>}){
 const [draft,setDraft]=useState<AcceptanceDraft|null>(null),[preview,setPreview]=useState<Awaited<ReturnType<WorkerTeamService['inspect']>>|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[accepting,setAccepting]=useState(false),[switching,setSwitching]=useState(false),[error,setError]=useState(''),[draftError,setDraftError]=useState(''),[field,setField]=useState(''),[attempt,setAttempt]=useState(0),[release,setRelease]=useState(false);
 const lock=useRef(false),alive=useRef(true),autosave=useRef<ReturnType<typeof setTimeout>|null>(null),confirmationTarget=useRef<View>(null),confirmationOrigin=useRef<Element|null|undefined>(undefined);
 const effectiveToken=draft?.pending?.request.token??token;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setPreview(null);let loaded=false;
  void drafts.read(person.id).then(async d=>{if(controller.signal.aborted)return;loaded=true;setDraft(d);const p=await service.inspect(person.id,d.pending?.request.token??token,controller.signal);if(!controller.signal.aborted)setPreview(p);}).catch(e=>{if(!controller.signal.aborted){if(!loaded)setDraft(null);setError(workerInvitationReadError(e));}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[drafts,service,person.id,token,attempt]);
 const recover=async(fallback?:AcceptanceDraft,expectedKey?:string)=>{try{const d=await drafts.read(person.id);if(alive.current){setDraft(fallback&&!d.pending?fallback:d);if(expectedKey&&d.pending?.request.operation_key===expectedKey)setDraftError('');}}catch(e){if(alive.current){if(!fallback)setDraft(null);setError(workerInvitationError(e));}}};
 const edit=(name:string,username:string)=>{if(!draft||draft.pending||lock.current)return;setDraft({...draft,name,username});setField('');};
 useEffect(()=>{if(!draft||draft.pending||busy)return;const snapshot=draft;let active=true;autosave.current=setTimeout(()=>{void drafts.write(person.id,snapshot).then(()=>{if(active&&alive.current)setDraftError('');}).catch(e=>{if(active&&alive.current)setDraftError(workerInvitationError(e));});},250);return()=>{active=false;if(autosave.current)clearTimeout(autosave.current);};},[draft,drafts,person.id,busy]);
 const accept=async()=>{if(lock.current||loading||!draft||!preview)return;setField('');setError('');const name=draft.name.trim(),username=draft.username.trim().toLowerCase();
  if(!draft.pending&&(!name||Array.from(name).length>200)){setField('name');return;}if(!draft.pending&&username&&!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username)){setField('username');return;}
  lock.current=true;if(Platform.OS==='web')confirmationOrigin.current=document.activeElement;if(autosave.current)clearTimeout(autosave.current);setBusy(true);setAccepting(true);let preserveCapture=!draft.pending,expectedKey:string|undefined;try{
   const pending=draft.pending??{request:{token:effectiveToken,operation_key:randomUUID(),name,username:username||null},inviteId:preview.invite.id,businessId:preview.invite.business_id};
   expectedKey=pending.request.operation_key;if(!draft.pending)await drafts.write(person.id,{schema_version:1,name,username,pending,confirmed:null});
   preserveCapture=false;const result=await service.accept(person.id,pending.request,pending);await drafts.confirm(person.id,pending.request.operation_key,result);
   if(alive.current)setAttempt(x=>x+1);
  }catch(e){confirmationOrigin.current=undefined;if(alive.current){if(preserveCapture)setDraftError(workerInvitationError(e));else setError(workerInvitationError(e));}}finally{await recover(preserveCapture?draft:undefined,preserveCapture?expectedKey:undefined);lock.current=false;if(alive.current){setBusy(false);setAccepting(false);}}
 };
 const preserveDraft=async()=>{if(!draft||draft.pending||preview?.invite.state==='accepted'&&preview.invite.accepted_by===person.id)return true;try{await drafts.write(person.id,draft);if(alive.current)setDraftError('');return true;}catch(e){if(alive.current)setDraftError(workerInvitationError(e));return false;}};
 const exit=async(expected:string)=>{if(lock.current)return;lock.current=true;if(autosave.current)clearTimeout(autosave.current);setBusy(true);setError('');try{if(!await preserveDraft())return;await onClose(expected);}catch(e){if(alive.current)setError(workerInvitationError(e));}finally{lock.current=false;if(alive.current)setBusy(false);}};
 const switchAccount=async()=>{if(lock.current)return;lock.current=true;if(autosave.current)clearTimeout(autosave.current);setBusy(true);setSwitching(true);setError('');try{
  if(!await preserveDraft())return;
  try{await signOut();}catch{if(alive.current)setError('No se confirmó el cierre de sesión. Reintenta.');}
 }finally{lock.current=false;if(alive.current){setBusy(false);setSwitching(false);}}};
 const confirmed=preview?.invite.state==='accepted'&&preview.invite.accepted_by===person.id&&!draft?.pending;
 useEffect(()=>{if(!confirmed||loading||confirmationOrigin.current===undefined)return;const origin=confirmationOrigin.current;confirmationOrigin.current=undefined;
  if(Platform.OS==='web')focusAttentionFeedback(confirmationTarget.current as unknown as HTMLElement|null,origin,document);
 },[confirmed,loading]);
 return <AccessPage title="Aceptar invitación" description="Comprueba el negocio y el correo antes de unirte."><Text>{person.email}</Text><DataState loading={loading} error={draftError||error} onRetry={()=>{if(draftError&&draft&&!draft.pending)setDraft({...draft});else setAttempt(x=>x+1);}}/>
  {draft?.pending?<><Text>Hay una aceptación pendiente. Reintenta los mismos datos para confirmar el resultado sin duplicarlo.{effectiveToken!==token?' Después podrás revisar el otro enlace.':''}</Text><PendingTabWarning/></>:null}
  {preview&&!loading?<Section title={preview.workshop_name}><StateLabel label="Acceso como operador" icon="account-outline"/><Text>{preview.invite.email}</Text>
   {confirmed?<><View ref={confirmationTarget} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><StateLabel label="Invitación aceptada" icon="check-circle-outline"/></View><Text>La invitación ya está aceptada por esta cuenta.</Text><Button mode="contained" disabled={busy} onPress={()=>void exit(effectiveToken)}>Abrir negocio</Button></>:draft?<>
    <Text>Si ya tienes perfil, se conservarán tu nombre y usuario actuales.</Text>
    <FieldInput label="Nombre" value={draft.name} onChangeText={v=>void edit(v,draft.username)} maxLength={200} disabled={busy||!!draft.pending} message={field==='name'?'Escribe tu nombre.':undefined}/>
    <FieldInput label="Usuario (opcional)" value={draft.username} onChangeText={v=>void edit(draft.name,v)} maxLength={40} autoCapitalize="none" autoCorrect={false} disabled={busy||!!draft.pending} message={field==='username'?'Usa de 3 a 40 letras minúsculas, números, puntos, guiones o guiones bajos.':undefined}/>
    <Button mode="contained" disabled={busy} loading={accepting} onPress={()=>void accept()}>{draft.pending?'Reintentar aceptación':'Aceptar y unirme'}</Button>
   </>:null}</Section>:null}
  {draft?.pending?<><Button disabled={busy} onPress={()=>setRelease(true)}>Liberar intento local</Button>{release?<Section title="La liberación no deshace el acceso"><Text>Si el servidor ya aceptó el enlace, el acceso seguirá registrado. Solo se libera el borrador de este dispositivo.</Text><Button disabled={busy} onPress={()=>{if(lock.current||!draft.pending)return;lock.current=true;setBusy(true);void drafts.release(person.id,draft.pending.request.operation_key).then(()=>setAttempt(x=>x+1)).catch(e=>setError(workerInvitationError(e))).finally(async()=>{await recover();lock.current=false;if(alive.current){setBusy(false);setRelease(false);}});}}>Liberar borrador</Button><Button onPress={()=>setRelease(false)}>Conservar intento</Button></Section>:null}</>:<Button disabled={busy} onPress={()=>void exit(token)}>Cerrar invitación</Button>}
  <Button disabled={busy} loading={switching} onPress={()=>void switchAccount()}>Usar otra cuenta</Button>
 </AccessPage>;
}
