import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useId } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from 'react-native-paper';
import { ActionButton as Button } from './components';
import type { PublicRoutes } from './AccessContext';
import { Page, Section, styles } from './shared';
import { useAccess } from './AccessContext';
import { SectionHeading } from './workspace';
import { WorkMasthead } from './work-surfaces';
import { InfoHint } from './secondary-feedback';

export function WelcomeScreen({ navigation }: NativeStackScreenProps<PublicRoutes, 'Welcome'>) {
  const { mode = 'demo',openInvite } = useAccess();
  const headingId = useId();
  useFocusEffect(useCallback(() => {
    if (Platform.OS === 'web') document.getElementById(headingId)?.focus();
  }, [headingId]));
  return <Page>
    <WorkMasthead label="GESTIÓN DE TRABAJOS"><SectionHeading headingId={headingId} title="Tu negocio, organizado" prominent subtitle="Recibe equipos y vehículos y conserva cada trabajo en un solo lugar." /></WorkMasthead>
    <Section title="Entrar a la app">
      <Button mode="contained" contentStyle={styles.button} icon="login"
        onPress={() => navigation.navigate('Login')}>Iniciar sesión</Button>
      {mode==='supabase'?<><InfoHint>¿Vas a administrar tu propio negocio? Empieza con una cuenta personal.</InfoHint><Button mode="outlined" icon="store-plus" accessibilityLabel="Crear cuenta de propietario" onPress={()=>navigation.navigate('Register')}>Crear cuenta</Button></>:null}
      {openInvite?<><InfoHint>¿Te invitaron a trabajar? Usa el enlace que te compartieron.</InfoHint><Button mode="outlined" icon="account-plus" accessibilityLabel="Tengo una invitación" onPress={openInvite}>Invitación</Button></>:null}
    </Section>
    <Section title="Todo empieza con un trabajo">
      <Text>Registra al cliente, identifica lo que necesita reparar y anota por qué llegó.</Text>
      <Text>Busca una recepción y consulta sus datos e historial cuando los necesites.</Text>
    </Section>
    <Text variant="bodySmall">{mode === 'demo' ? 'Esta versión usa datos ficticios. No ingreses información real del negocio.' :
      'Acceso con correo y contraseña a los negocios donde tienes una membresía activa.'}</Text>
  </Page>;
}
