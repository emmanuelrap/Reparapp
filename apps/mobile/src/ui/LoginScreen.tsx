import { Accordion } from './Accordion';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { List, Text, TextInput } from 'react-native-paper';
import { FieldInput } from './forms';
import { ActionButton as Button, DataState } from './components';
import { AccessPage } from './access-presentation';
import { developmentLogin } from '../data/development-login';
import { AccessError } from '../domain/access';
import { AuthClientError, authErrorMessage } from '../data/supabase-auth';
import { LOCAL_TEST_PASSWORD, localAccounts } from '../data/local-access';
import { useAccess } from './AccessContext';
import { Section, errorMessage, styles } from './shared';
import { layout } from '../theme';

export function LoginScreen({disableDevelopmentFill=false}:{disableDevelopmentFill?:boolean}={}) {
  const { signIn, mode = 'demo', openRecovery } = useAccess();
  const real = mode === 'supabase';
  const identifierLabel = real ? 'Correo' : 'Usuario o correo';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const identifierRef = useRef<{ focus: () => void }>(null);
  const passwordRef = useRef<{ focus: () => void }>(null);
  const submitting = useRef(false), edited = useRef(false);
  useEffect(() => {
    if (disableDevelopmentFill || !__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 3000);
    void developmentLogin(__DEV__, mode, window.location.origin, controller.signal).then(value => {
      if (value && !controller.signal.aborted && !edited.current && !submitting.current) {
        setIdentifier(value.identifier); setPassword(value.password);
      }
    });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [mode,disableDevelopmentFill]);
  const submit = async () => {
    if (submitting.current) return;
    setSubmitted(true); setError('');
    if (!identifier.trim()) { identifierRef.current?.focus(); return; }
    if (!password) { passwordRef.current?.focus(); return; }
    submitting.current = true; setBusy(true);
    try { await signIn({ identifier, password }); }
    catch (e) {
      setError(e instanceof AuthClientError ? authErrorMessage(e) : e instanceof AccessError ? (e.code === 'NO_ACCESS' ?
        'Esta cuenta no tiene acceso a un negocio activo. Consulta al propietario.' :
        'Revisa tu usuario o correo y contraseña.') : errorMessage(e));
      passwordRef.current?.focus();
    } finally { submitting.current = false; setBusy(false); }
  };
  return <AccessPage title="Bienvenido de nuevo" description="Entra a tu cuenta para continuar con los trabajos de tus negocios.">
    <Section title="Tu cuenta">
      <FieldInput inputRef={identifierRef} label={identifierLabel} accessibilityLabel={identifierLabel}
        value={identifier} onChangeText={value => { edited.current = true; setIdentifier(value); setSubmitted(false); setError(''); }}
        autoCapitalize="none" autoCorrect={false} autoComplete={real ? 'email' : 'username'}
        textContentType={real ? 'emailAddress' : 'username'} keyboardType={real ? 'email-address' : 'default'}
        returnKeyType="next" submitBehavior="submit" {...(Platform.OS === 'web' ? {blurOnSubmit:false} : {})}
        onSubmitEditing={() => passwordRef.current?.focus()} disabled={busy}
        message={submitted && !identifier.trim() ? `Escribe tu ${identifierLabel.toLowerCase()}.` : undefined} style={styles.input} />
      <FieldInput inputRef={passwordRef} label="Contraseña" accessibilityLabel="Contraseña"
        value={password} onChangeText={value => { edited.current = true; setPassword(value); setSubmitted(false); setError(''); }}
        secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password"
        textContentType="password" returnKeyType="go" submitBehavior="submit" {...(Platform.OS === 'web' ? {blurOnSubmit:false} : {})}
        onSubmitEditing={() => void submit()} disabled={busy}
        message={submitted && !!identifier.trim() && !password ? 'Escribe tu contraseña.' : undefined} style={styles.input}
        right={<TextInput.Icon icon={visible ? 'eye-off-outline' : 'eye-outline'}
          style={{ width: layout.touchTarget, height: layout.touchTarget, margin: 0 }}
          accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onPress={() => setVisible(v => !v)} disabled={busy} />} />
      <DataState error={error} />
      <Button mode="contained" icon="login" contentStyle={styles.button} loading={busy} disabled={busy}
        onPress={() => void submit()}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</Button>
      {real && openRecovery ? <Button disabled={busy} onPress={openRecovery}>Olvidé mi contraseña</Button> : null}
    </Section>
      {!real ? <Accordion title="Datos para probar" left={props => <List.Icon {...props} icon="flask-outline" />}>
        <View style={{ paddingVertical: 8, gap: 8 }}>
          <Text>Acceso local de prueba; Supabase aún no está conectado. No uses tu contraseña real.</Text>
          <Text>Toca una cuenta para completar el usuario y la contraseña. Después pulsa Iniciar sesión.</Text>
        </View>
        {localAccounts.slice(0, 3).map(account => <List.Item key={account.userId} title={account.username}
          description={account.email} accessibilityRole="button"
          accessibilityLabel={'Usar cuenta de prueba ' + account.username}
          accessibilityState={{ disabled: busy }} disabled={busy}
          right={props => <List.Icon {...props} icon="arrow-up-left" />}
          onPress={() => {
            if (submitting.current) return;
            setIdentifier(account.username); setPassword(LOCAL_TEST_PASSWORD);
            setVisible(false); setSubmitted(false); setError('');
          }} />)}
        <Text>Contraseña para estas cuentas: {LOCAL_TEST_PASSWORD}</Text>
      </Accordion> : null}
  </AccessPage>;
}
