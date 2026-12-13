import {useCallback,useEffect,useRef,useState} from 'react';
import {Linking,Platform} from 'react-native';
import type {IncomingInvites} from '../data/incoming-invite';
import {workerTeamError} from '../domain/worker-team';

export function useIncomingInvite(store:IncomingInvites){
 const [token,setToken]=useState<string|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[epoch,setEpoch]=useState(0);
 const mounted=useRef(true),generation=useRef(0);
 const refresh=useCallback(async()=>{const n=++generation.current;setLoading(true);setError('');try{const current=await store.read();if(mounted.current&&n===generation.current)setToken(current);}catch(e){if(mounted.current&&n===generation.current)setError(workerTeamError(e));}finally{if(mounted.current&&n===generation.current)setLoading(false);}},[store]);
 const capture=useCallback(async(input:string)=>{const n=++generation.current;setLoading(true);setError('');try{
  const current=await store.capture(input);if(mounted.current&&n===generation.current){setToken(current);setEpoch(x=>x+1);}return current;
 }catch(e){if(mounted.current&&n===generation.current)setError(workerTeamError(e));throw e;}finally{if(mounted.current&&n===generation.current)setLoading(false);}},[store]);
 const clear=useCallback(async(expected?:string)=>{const n=++generation.current;setLoading(true);setError('');try{const current=await store.clear(expected);if(mounted.current&&n===generation.current){setToken(current);setEpoch(x=>x+1);}}catch(e){if(mounted.current&&n===generation.current)setError(workerTeamError(e));throw e;}finally{if(mounted.current&&n===generation.current)setLoading(false);}},[store]);
 useEffect(()=>{
  mounted.current=true;
  let active=true;
  const receive=async(url:string|null)=>{if(!active||!url||!url.includes('#worker-invite='))return;try{await capture(url);
   // Persist before removing the secret fragment. Do not consume Auth/session fragments.
   if(active&&Platform.OS==='web'&&window.location.href===url)window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
  }catch{/* The persistent error offers recovery without silently dropping the link. */}};
  void refresh().then(()=>active?(Platform.OS==='web'?receive(window.location.href):Linking.getInitialURL().then(receive)):undefined).catch(()=>{if(active)setError('No se pudo recuperar el enlace inicial. Reintenta o pega el enlace.');});
  const subscription=Linking.addEventListener('url',event=>{void receive(event.url);});
  const hash=()=>{void receive(window.location.href);};if(Platform.OS==='web')window.addEventListener('hashchange',hash);
  return()=>{active=false;mounted.current=false;generation.current++;subscription.remove();if(Platform.OS==='web')window.removeEventListener('hashchange',hash);};
 },[capture,refresh]);
 return {token,loading,error,epoch,capture,clear,refresh};
}
