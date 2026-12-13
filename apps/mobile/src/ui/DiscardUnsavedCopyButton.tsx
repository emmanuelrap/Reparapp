import {useState} from 'react';
import {Portal,Text} from 'react-native-paper';
import {ActionButton} from './components';
import {Dialog} from './AppDialog';

// Closing a transient copy may destroy the only remaining version of an edit.
export function DiscardUnsavedCopyButton({onDiscard,focusReturnId}:{onDiscard:()=>void;focusReturnId:string}){
 const [confirm,setConfirm]=useState(false);
 return <><ActionButton onPress={()=>setConfirm(true)}>Descartar copia sin guardar</ActionButton>
  <Portal><Dialog visible={confirm} focusReturnId={focusReturnId} onDismiss={()=>setConfirm(false)}><Dialog.Title>Descartar copia sin guardar</Dialog.Title><Dialog.Content><Text>Esta copia solo está en memoria y podría ser la única versión de estos datos. Al descartarla no podrás recuperarla desde esta pantalla. No cambia los datos guardados ni otras capturas.</Text></Dialog.Content><Dialog.Actions><ActionButton onPress={()=>setConfirm(false)}>Conservar copia</ActionButton><ActionButton onPress={()=>{setConfirm(false);onDiscard();}}>Descartar copia</ActionButton></Dialog.Actions></Dialog></Portal></>;
}
