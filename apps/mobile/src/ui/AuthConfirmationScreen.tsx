import {useState} from 'react';import {Text} from 'react-native-paper';
import {LoadingIndicator} from './LoadingFeedback';
import {ActionButton} from './components';import {Section} from './shared';import {AccessPage} from './access-presentation';import {FieldInput} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';
import type {ConfirmationStatus} from '../data/auth-confirmation';
import type {WorkerSignup} from '../data/worker-signup';import {ConfirmationResend} from './ConfirmationResend';
export function AuthConfirmationScreen({status,onContinue,onRecovery,onRetry,signup,signedIn=false,sessionKnown=true}:{status:ConfirmationStatus|'loading';onContinue:()=>void;onRecovery:()=>void;onRetry:()=>void;signup:WorkerSignup;signedIn?:boolean;sessionKnown?:boolean}){
 const [resend,setResend]=useState(false),[email,setEmail]=useState('');
 const titles={loading:'Validando confirmación',success:'Correo confirmado',expired:'El enlace venció o ya no es válido',invalid:'No se pudo validar el enlace',unavailable:'No pudimos comprobar la confirmación',recovery:'Recupera tu contraseña en la app'};
 return <AccessPage title={titles[status]} description="Confirmación de tu cuenta">
 {status==='loading'?<LoadingIndicator label="Validando confirmación"/>:<>
 <Section title="Qué sigue" tone={status==='success'?'summary':'default'}><StateLabel label={status==='success'?'Correo confirmado':status==='unavailable'?'Resultado sin comprobar':status==='recovery'?'Recuperación por código':'Enlace no válido'} icon={status==='success'?'check-circle-outline':'information-outline'}/>
 <Text accessibilityLiveRegion="polite">{status==='success'?(!sessionKnown?'Se confirmó el correo del enlace. Confirmarlo no crea un negocio ni acepta una invitación.':signedIn?'Se confirmó el correo del enlace. Confirmarlo no crea un negocio ni acepta una invitación.':'Tu correo está confirmado. Inicia sesión para continuar; confirmar el correo no crea un negocio ni acepta una invitación.'):status==='recovery'?'Solicita un código desde la recuperación de contraseña e introdúcelo en la app.':status==='unavailable'?'Revisa tu conexión y vuelve a comprobar el resultado. No damos la confirmación por hecha.':'Si ya confirmaste tu correo, intenta iniciar sesión. Si aún no está confirmado, solicita otro correo desde el registro.'}</Text>
 {status==='unavailable'?<ActionButton mode="contained" onPress={onRetry}>Volver a comprobar</ActionButton>:null}
 {sessionKnown&&signedIn?<InfoHint>Tu sesión actual no cambió. Si estás usando otra cuenta, cierra sesión para entrar con el correo que acabas de confirmar.</InfoHint>:null}
 {status==='recovery'?<ActionButton mode="contained" onPress={onRecovery}>Recuperar contraseña</ActionButton>:null}
 {status==='expired'||status==='invalid'?<><ActionButton onPress={()=>setResend(true)}>Solicitar otro correo</ActionButton>{resend?<><FieldInput label="Correo de tu cuenta" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254}/><ConfirmationResend signup={signup} email={email} initialWait={0}/></>:null}</>:null}
 <ActionButton mode={status==='success'?'contained':'outlined'} onPress={onContinue}>{!sessionKnown?'Continuar':signedIn?'Volver a la app':'Continuar al acceso'}</ActionButton>
 </Section></>}</AccessPage>;
}
