import {ConfirmationResend} from './ConfirmationResend';
import {useRef,useState} from 'react';
import {Platform} from 'react-native';
import {Text} from 'react-native-paper';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {validateSignup,type WorkerSignup} from '../data/worker-signup';
import {ItemError} from '../domain/job-items';
import {accountPasswordHint} from '../domain/account-password';
import type {PublicRoutes} from './AccessContext';
import {ActionButton,DataState} from './components';import {Section} from './shared';
import {AccessPage} from './access-presentation';import {FieldInput} from './forms';import {InfoHint,StateLabel} from './secondary-feedback';
export function OwnerRegistrationScreen({navigation,signup,onStart,onExisting}:{navigation:NativeStackScreenProps<PublicRoutes,'Register'>['navigation'];signup:WorkerSignup;onStart:()=>void;onExisting:()=>void}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[field,setField]=useState(''),[sent,setSent]=useState(false);const lock=useRef(false);
 const emailInput=useRef<{focus:()=>void}>(null),passwordInput=useRef<{focus:()=>void}>(null);
 const submit=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setField('');try{validateSignup(email,password);onStart();await signup.submit(email,password);setPassword('');setSent(true);}catch(e){if(e instanceof ItemError&&e.code==='VALIDATION_ERROR'){setField(e.field??'email');(e.field==='password'?passwordInput:emailInput).current?.focus();}else setError(e instanceof ItemError&&e.code==='RATE_LIMIT'?'Espera unos minutos antes de intentar de nuevo.':'No se confirmó el registro. Revisa tu correo; si ya tienes cuenta, inicia sesión antes de repetirlo.');}finally{lock.current=false;setBusy(false);}};
 return <AccessPage title="Crear cuenta de propietario" description="Primero tu cuenta personal; después configurarás el negocio.">
 {sent?<Section title="Revisa tu correo"><StateLabel label="Confirmación pendiente" icon="email-outline"/><Text>Abre el enlace de confirmación e inicia sesión. Si ya existe una cuenta con ese correo, utiliza sus credenciales.</Text><InfoHint>El registro por sí solo no crea un negocio.</InfoHint><ConfirmationResend signup={signup} email={email}/><ActionButton mode="contained" onPress={()=>navigation.navigate('Login')}>Iniciar sesión y continuar</ActionButton></Section>:<Section title="Tu acceso personal">
 <FieldInput inputRef={emailInput} label="Correo" value={email} onChangeText={value=>{setEmail(value);if(field==='email')setField('');}} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} editable={!busy} {...(Platform.OS==='web'?{blurOnSubmit:false}:{})} returnKeyType="next" submitBehavior="submit" onSubmitEditing={()=>passwordInput.current?.focus()} message={field==='email'?'Escribe un correo válido.':undefined}/>
 <FieldInput inputRef={passwordInput} label="Contraseña" value={password} onChangeText={value=>{setPassword(value);if(field==='password')setField('');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" maxLength={128} editable={!busy} {...(Platform.OS==='web'?{blurOnSubmit:false}:{})} returnKeyType="go" submitBehavior="submit" onSubmitEditing={()=>void submit()} message={field==='password'?accountPasswordHint:undefined} helper={accountPasswordHint}/>
 <DataState error={error}/><ActionButton mode="contained" icon="account-plus-outline" loading={busy} onPress={()=>void submit()}>Crear mi cuenta</ActionButton><ActionButton disabled={busy} onPress={()=>{onExisting();navigation.navigate('Login');}}>Ya tengo cuenta</ActionButton></Section>}
 </AccessPage>;
}
