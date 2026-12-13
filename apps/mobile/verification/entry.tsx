// Standalone verification entry. Never imported by the application entry point.
import { registerRootComponent } from 'expo';
import { Linking, Share } from 'react-native';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SupabaseAuthApp } from '../src/ui/SupabaseAuthApp';
import { JobMediaService } from '../src/data/job-media';

const origin = 'http://127.0.0.1:8094';
if (!__DEV__ || globalThis.location?.origin !== origin) throw Error('Isolated verification origin required');
const request = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, origin);
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) return Promise.reject(Error('External verification request blocked'));
  return request(input, init);
};
const effect = async (kind: string) => { await request(origin + '/fixture/effect', {method:'POST',body:JSON.stringify({kind})}); };
Linking.openURL = async () => { await effect('whatsapp-opening-simulated'); };
Share.share = async () => { await effect('share-cancelled-simulated'); return {action:Share.dismissedAction}; };
Object.defineProperty(navigator, 'canShare', {configurable:true,value:()=>true});
Object.defineProperty(navigator, 'share', {configurable:true,value:async()=>{
  await effect('web-share-cancelled-simulated'); throw new DOMException('Fixture cancelled','AbortError');
}});
// Production requires HTTPS signed links. This HTTP-only fixture previews verified
// downloaded bytes instead; it does not relax the production URL boundary.
const previews = new Set<string>();
JobMediaService.prototype.url = async function(scope, entry) {
  const file = await this.download(scope, entry);
  const url = URL.createObjectURL(new Blob([file.bytes], {type:file.mime}));
  previews.add(url); return url;
};
addEventListener('pagehide', () => { for (const url of previews) URL.revokeObjectURL(url); previews.clear(); });
function VerificationApp() {
  return <SafeAreaProvider><PaperProvider theme={MD3LightTheme} settings={{icon:({name,color,size})=>
    <MaterialCommunityIcons name={name as keyof typeof MaterialCommunityIcons.glyphMap} color={color} size={size}/>}}>
    <SupabaseAuthApp url={origin} publishableKey="sb_publishable_local_fixture_only"/>
  </PaperProvider></SafeAreaProvider>;
}
registerRootComponent(VerificationApp);
