import {createContext,useCallback,useContext,useId,useLayoutEffect,useMemo,useState,type PropsWithChildren} from 'react';
import {useNavigation,usePreventRemove,type NavigationAction} from '@react-navigation/native';
import {Portal,Text} from 'react-native-paper';
import {ActionButton} from './components';
import {Dialog} from './AppDialog';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {longTextWrap} from './text-wrap';
import {Section} from './shared';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';

type Copy={text?:string;orphan:boolean};
type Registry={update:(id:string,active:boolean,text?:string)=>void;unmount:(id:string)=>void};
const Context=createContext<Registry|null>(null);
const CopyListContext=createContext<ReadonlyMap<string,Copy>>(new Map());

// A detail route may retain several mounted panels: one guard owns their combined decision.
export function DetailCopyGuard({children,focusReturnId}:PropsWithChildren<{focusReturnId:string}>){
 const [copies,setCopies]=useState<ReadonlyMap<string,Copy>>(()=>new Map()),[action,setAction]=useState<NavigationAction|null>(null);
 const navigation=useNavigation();
 const update=useCallback<Registry['update']>((id,active,text)=>setCopies(previous=>{const old=previous.get(id);if(!active&&!old||active&&old&&!old.orphan&&old.text===text)return previous;const next=new Map(previous);if(active)next.set(id,{text,orphan:false});else next.delete(id);return next;}),[]);
 const unmount=useCallback<Registry['unmount']>(id=>setCopies(previous=>{const old=previous.get(id);if(!old)return previous;const next=new Map(previous);if(old.text)next.set(id,{...old,orphan:true});else next.delete(id);return next;}),[]);
 const registry=useMemo(()=>({update,unmount}),[update,unmount]);
 useUnsavedCopyUnloadGuard(copies.size>0);
 usePreventRemove(copies.size>0,({data})=>setAction(data.action));
 return <Context.Provider value={registry}><CopyListContext.Provider value={copies}>{children}<Portal><Dialog visible={action!==null} focusReturnId={focusReturnId} onDismiss={()=>setAction(null)}>
  <Dialog.Title>{copies.size===1?'Salir sin guardar la copia':'Salir sin guardar las copias'}</Dialog.Title>
  <Dialog.Content><Text>{copies.size===1?'Hay una copia sin guardar. Solo permanece en esta pantalla y se perderá al salir.':'Hay varias copias sin guardar. Solo permanecen en esta pantalla y se perderán al salir.'} Puedes quedarte para copiar sus datos. Salir no cambia los datos guardados.</Text></Dialog.Content>
  <Dialog.Actions><ActionButton onPress={()=>setAction(null)}>{copies.size===1?'Conservar copia':'Conservar copias'}</ActionButton><ActionButton onPress={()=>{const next=action;setAction(null);if(next)navigation.dispatch(next);}}>{copies.size===1?'Salir y perder copia':'Salir y perder copias'}</ActionButton></Dialog.Actions>
 </Dialog></Portal></CopyListContext.Provider></Context.Provider>;
}

export function DetailRecoveredCopies({visible,focusReturnId}:{visible:boolean;focusReturnId:string}){
 const registry=useContext(Context),copies=useContext(CopyListContext);
 if(!visible||!registry)return null;
 return <>{[...copies.entries()].filter(([,copy])=>copy.orphan&&copy.text).map(([id,copy])=><Section key={id} title="Copia sin guardar recuperada"><Text>Esta copia permanece solo en esta pantalla. No se aplicó a los datos actuales.</Text><Text selectable style={longTextWrap}>{copy.text}</Text><DiscardUnsavedCopyButton focusReturnId={focusReturnId} onDiscard={()=>registry.update(id,false)}/></Section>)}</>;
}

export function useDetailCopyRegistration(active:boolean,text?:string){
 const registry=useContext(Context),id=useId();
 useLayoutEffect(()=>{registry?.update(id,active,text);},[registry,id,active,text]);
 useLayoutEffect(()=>()=>registry?.unmount(id),[registry,id]);
}
