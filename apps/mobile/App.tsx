import { paperTheme, navigationHeader, navigationTheme } from './src/theme';
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StatusBar } from 'expo-status-bar';
import * as Crypto from 'expo-crypto';
import { Button, PaperProvider, Text } from 'react-native-paper';
import { LoadingIndicator } from './src/ui/LoadingFeedback';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { readDataConfig } from './src/config/data-mode';
import { DemoRepository } from './src/data/demo-repository';
import { LocalAccessGateway } from './src/data/local-access';
import { AccessError, selectBusiness, type AppIdentity, type SignInInput } from './src/domain/access';
import { DraftStore } from './src/domain/draft';
import type { DemoSession } from './src/domain/types';
import { DemoContext, type Routes } from './src/ui/DemoContext';
import { JobsScreen } from './src/ui/JobsScreen';
import { ReceiveScreen } from './src/ui/ReceiveScreen';
import { DetailScreen } from './src/ui/DetailScreen';
import { DemoNotice, Page, errorMessage } from './src/ui/shared';
import { AccessContext, type PublicRoutes } from './src/ui/AccessContext';
import { WelcomeScreen } from './src/ui/WelcomeScreen';
import { HelpButton } from './src/ui/HelpGuide';
import { LoginScreen } from './src/ui/LoginScreen';
import { SupabaseAuthApp } from './src/ui/SupabaseAuthApp';

const Stack = createNativeStackNavigator<Routes>();
const PublicStack = createNativeStackNavigator<PublicRoutes>();
const uuid = () => Crypto.randomUUID();
const repository = new DemoRepository({ storage: AsyncStorage, uuid,
  now: () => new Date().toISOString(),
  hash: text => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text) });
const drafts = new DraftStore(AsyncStorage);
const access = new LocalAccessGateway(userId => repository.accesses(userId));
const icons = { icon: ({ name, color, size }: { name: string; color?: string; size: number }) =>
  <MaterialCommunityIcons name={name as keyof typeof MaterialCommunityIcons.glyphMap} color={color} size={size} /> };

function DemoApp() {
  const [account, setAccount] = useState<{ identity: AppIdentity; session: DemoSession } | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setReady(false);
    void (async () => {
      const config = readDataConfig(process.env.EXPO_PUBLIC_DATA_MODE,
        process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
      if (config.mode !== 'demo') {
        throw Error('La integración Supabase sigue pendiente. Esta versión solo implementa demo; no se cambió de modo automáticamente.');
      }
      await repository.initialize();
      if (active) setReady(true);
    })().catch(e => { if (active) setError(e instanceof Error && !(e.name === 'DomainError') ? e.message : errorMessage(e)); });
    return () => { active = false; };
  }, [attempt]);
  const signIn = async (input: SignInInput) => {
    const identity = await access.signIn(input);
    const first = identity.businesses[0];
    if (!first) throw new AccessError('NO_ACCESS');
    setAccount({ identity, session: selectBusiness(identity, first.id) });
  };
  const signOut = async () => { await access.signOut(); setAccount(null); };
  const selectWorkshop = (businessId: string) => {
    if (account) setAccount({ identity: account.identity, session: selectBusiness(account.identity, businessId) });
  };
  return <PaperProvider theme={paperTheme} settings={icons}>
    <StatusBar style={'light'} />
    {!ready ? <Page>{error ? <>
      <Text accessibilityRole="alert">{error}</Text>
      <Button onPress={() => setAttempt(a => a + 1)}>Reintentar preparación local</Button>
    </> : <LoadingIndicator label="Preparando datos ficticios" />}</Page> :
      <>
        {account ? <DemoContext.Provider value={{ repository, drafts, session: account.session,
          identity: account.identity, selectWorkshop, signOut, uuid }}>
        <NavigationContainer key={account.identity.userId + ':' + account.session.business_id}
          theme={navigationTheme}>
          <Stack.Navigator screenOptions={{ ...navigationHeader, headerRight: () => <HelpButton /> }}>
            <Stack.Screen name="Jobs" component={JobsScreen} options={{ title: 'Trabajos', headerShown: false }} />
            <Stack.Screen name="Receive" component={ReceiveScreen} options={{ title: 'Nuevo trabajo', gestureEnabled: false }} />
            <Stack.Screen name="Detail" component={DetailScreen} options={{ title: 'Detalle del trabajo' }} />
          </Stack.Navigator>
        </NavigationContainer>
        </DemoContext.Provider> : <AccessContext.Provider value={{ signIn }}>
          <NavigationContainer key="public" theme={navigationTheme}>
            <PublicStack.Navigator screenOptions={navigationHeader}>
              <PublicStack.Screen name="Welcome" component={WelcomeScreen} options={{ title: 'Trabajos', headerShown: false }} />
              <PublicStack.Screen name="Login" component={LoginScreen} options={{ title: 'Iniciar sesión' }} />
            </PublicStack.Navigator>
          </NavigationContainer>
        </AccessContext.Provider>}
        <DemoNotice />
      </>}
  </PaperProvider>;
}
export default function App() {
  try {
    const config = readDataConfig(process.env.EXPO_PUBLIC_DATA_MODE,
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_KEY);
    return <SafeAreaProvider>{config.mode === 'demo' ? <DemoApp /> :
      <PaperProvider theme={paperTheme} settings={icons}>
        <StatusBar style={'light'} />
        <SupabaseAuthApp url={config.url} publishableKey={config.publishableKey} />
      </PaperProvider>}</SafeAreaProvider>;
  } catch {
    return <SafeAreaProvider><PaperProvider theme={paperTheme}>
      <Page><Text accessibilityRole="alert">Configuración inválida. Revisa las variables locales de Supabase y reinicia Expo.</Text></Page>
    </PaperProvider></SafeAreaProvider>;
  }
}
