import {useState} from 'react';
import {useNavigation,usePreventRemove,type NavigationAction} from '@react-navigation/native';
import {Portal,Text} from 'react-native-paper';
import {ActionButton} from './components';
import {Dialog} from './AppDialog';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';

// Use once per route; independent guards on one route must be coordinated first.
export function UnsavedCopyNavigationGuard({active,focusReturnId}:{active:boolean;focusReturnId:string}){
 const navigation=useNavigation(),[action,setAction]=useState<NavigationAction|null>(null);
 useUnsavedCopyUnloadGuard(active);
 usePreventRemove(active,({data})=>setAction(data.action));
 return <Portal><Dialog visible={action!==null} focusReturnId={focusReturnId} onDismiss={()=>setAction(null)}>
  <Dialog.Title>Salir sin guardar la copia</Dialog.Title>
  <Dialog.Content><Text>La copia solo está en esta pantalla y se perderá al salir. Puedes conservarla para copiar sus datos. Salir no cambia los datos guardados.</Text></Dialog.Content>
  <Dialog.Actions><ActionButton onPress={()=>setAction(null)}>Conservar copia</ActionButton><ActionButton onPress={()=>{const next=action;setAction(null);if(next)navigation.dispatch(next);}}>Salir y perder copia</ActionButton></Dialog.Actions>
 </Dialog></Portal>;
}
