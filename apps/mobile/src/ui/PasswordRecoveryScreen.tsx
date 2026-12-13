import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {Text} from 'react-native-paper';
import {PasswordRecovery,RecoveryError,recoveryMessage,recoveryCodeMaxLength} from '../data/password-recovery';
import {accountPasswordHint} from '../domain/account-password';
import {ActionButton as Button,DataState} from './components';
import {Section} from './shared';import {AccessPage} from './access-presentation';import {FieldInput} from './forms';
import {FormStep} from './workspace';import {InfoHint,StateLabel} from './secondary-feedback';
export function PasswordRecoveryScreen({service,onClose}:{service:PasswordRecovery;onClose():void}){
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof document==='undefined')return;
  const previousTitle=document.title,title='Recuperar contraseña';
  document.title=title;
  return ()=>{if(document.title===title)document.title=previousTitle;};
 },[]);
 const [email,setEmail]=useState(''),[token,setToken]=useState(''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
 const [stage,setStage]=useState<'request'|'verify'|'password'|'closing'|'done'>('request'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState('');const lock=useRef(false);
 const execute=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setField('');try{await action();}catch(e){if(e instanceof RecoveryError&&e.code==='SIGN_OUT'){setStage('closing');setPassword('');setConfirmation('');setToken('');}setField(e instanceof RecoveryError?e.code:'');setError(recoveryMessage(e));}finally{lock.current=false;setBusy(false);}};
 const inputError=['EMAIL','TOKEN','PASSWORD','MISMATCH'].includes(field);
 const clearInputError=(...codes:RecoveryError['code'][])=>{if(codes.some(code=>code===field)){setField('');setError('');}};
 const requestCode=()=>execute(async()=>{if(stage!=='request')return;await service.request(email);setStage('verify');});
 return <AccessPage title={stage==='closing'?'Finalizar recuperación':'Recuperar contraseña'} description="Recupera el acceso a tu cuenta sin perder los datos de tus negocios.">
 {stage==='done'?<Section title="Contraseña actualizada"><StateLabel label="Cambio confirmado" icon="check-circle-outline"/><Text>Inicia sesión con la nueva contraseña.</Text><Button mode="contained" onPress={onClose}>Volver al acceso</Button></Section>:<Section title="Recuperación de tu cuenta">
 <FormStep number={stage==='request'?1:stage==='verify'?2:3} title={stage==='request'?'Solicitar código':stage==='verify'?'Validar código':stage==='closing'?'Finalizar recuperación':'Crear nueva contraseña'}/>
 {stage==='request'||stage==='verify'?<FieldInput label="Correo de tu cuenta" value={email} onChangeText={value=>{setEmail(value);clearInputError('EMAIL');}} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" returnKeyType="go" submitBehavior="submit" {...(Platform.OS==='web'?{blurOnSubmit:false}:{})} onSubmitEditing={()=>void requestCode()} disabled={busy} editable={stage!=='verify'} message={field==='EMAIL'?error:undefined}/>:null}
 {stage==='request'?<><Text>Recibe un código para recuperar tu cuenta.</Text><Button mode="contained" icon="email-outline" loading={busy} disabled={busy} onPress={()=>void requestCode()}>Solicitar código</Button></>:null}
 {stage==='verify'?<><Text>Si existe una cuenta con ese correo, recibirás las instrucciones.</Text><InfoHint>Si no encuentras el mensaje en tu bandeja de entrada, revisa Spam o Correo no deseado.</InfoHint><FieldInput label="Código de recuperación" value={token} onChangeText={value=>{setToken(value);clearInputError('TOKEN');}} keyboardType="number-pad" autoComplete="one-time-code" secureTextEntry maxLength={recoveryCodeMaxLength} helper="Introduce todos los dígitos del código que recibiste." disabled={busy} message={field==='TOKEN'?error:undefined}/>
 <Button mode="contained" loading={busy} disabled={busy} onPress={()=>void execute(async()=>{await service.verify(email,token);setToken('');setStage('password');})}>Validar código</Button><Button disabled={busy} onPress={()=>{setStage('request');setToken('');setError('');setField('');}}>Solicitar otro código</Button></>:null}
 {stage==='password'?<><Text>Elige una contraseña nueva para tu cuenta.</Text><FieldInput label="Nueva contraseña" value={password} onChangeText={value=>{setPassword(value);clearInputError('PASSWORD','MISMATCH');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" helper={accountPasswordHint} disabled={busy} message={field==='PASSWORD'?error:undefined}/>
 <FieldInput label="Repetir contraseña" value={confirmation} onChangeText={value=>{setConfirmation(value);clearInputError('MISMATCH');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" disabled={busy} message={field==='MISMATCH'?error:undefined}/>
 <Button mode="contained" loading={busy} disabled={busy} onPress={()=>void execute(async()=>{await service.update(password,confirmation);setPassword('');setConfirmation('');setStage('done');})}>Guardar contraseña</Button></>:null}
 {stage==='closing'?<Button mode="contained" loading={busy} disabled={busy} onPress={()=>void execute(async()=>{await service.finish();setStage('done');})}>Finalizar recuperación</Button>:null}
 <DataState error={error&&!inputError?error:undefined}/><Button disabled={busy} onPress={()=>void execute(async()=>{await service.cancel();setPassword('');setConfirmation('');setToken('');onClose();})}>Cancelar y volver</Button></Section>}
 </AccessPage>;
}
