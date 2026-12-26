import { Accordion } from './Accordion';
import { Dialog } from './AppDialog';
import {useCallback,useState} from 'react';
import {View} from 'react-native';
import { Portal, Text } from 'react-native-paper';
import {SearchInput} from './SearchInput';
import {styles} from './shared';
import type {SupplyCatalog} from '../data/supply-catalog';
import {currentSupplySelection,supplyErrorMessage,type SupplyEntry,type SupplyKind,type CatalogScope} from '../domain/supply-catalog';
import {ActionButton,DataState} from './components';
import {RecordAction} from './forms';
import {useRemoteResource} from './useRemoteResource';
// Loaded only when opened: a missing catalog migration never blocks manual capture.
export function SupplyPicker({service,scope,kind,disabled,onSelect}:{service:SupplyCatalog;scope:CatalogScope;kind:SupplyKind;disabled:boolean;onSelect:(entry:SupplyEntry,entries:SupplyEntry[])=>void}){
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[selected,setSelected]=useState<SupplyEntry|null>(null);
 const load=useCallback((signal:AbortSignal)=>open?service.read(scope,signal):Promise.resolve({items:[],role:'operator' as const}),[service,scope.actorId,scope.businessId,open]);
 const resource=useRemoteResource(load,false,supplyErrorMessage);
 const term=search.trim().toLocaleLowerCase('es-MX');
 const items=(resource.data?.items??[]).filter(t=>t.kind===kind&&!t.is_archived&&t.name.toLocaleLowerCase('es-MX').includes(term));
 const noun=kind==='store'?'tienda':'refacción';
 const currentSelection=currentSupplySelection(selected,resource.data?.items??[]);
 return <>
  <Accordion title={`Elegir ${noun} del catálogo`} titleNumberOfLines={0} expanded={open} onPress={()=>{if(!disabled){setOpen(v=>!v);}}}>
   <View style={styles.gap}>
   {disabled?<Text>La operación está pendiente; el borrador se conserva sin cambios.</Text>:null}
   <DataState loading={resource.loading} error={resource.error} onRetry={resource.retry}/>
   {!resource.loading&&!resource.error&&resource.data?<>
    <SearchInput placeholder={`Buscar ${noun}`} accessibilityLabel={`Buscar ${noun}`} value={search} onChangeText={setSearch} maxLength={200}/>
    {items.map(t=><RecordAction key={t.id} label={t.name} accessibilityLabel={`Usar ${noun}: ${t.name}`} disabled={disabled} onPress={()=>setSelected(t)}/>)}
    {!items.length?<Text>{term?'No hay coincidencias para esta búsqueda. Limpia la búsqueda o escribe los datos manualmente.':'No hay opciones disponibles. Puedes escribir los datos manualmente.'}</Text>:null}
   </>:null}
   </View></Accordion>
  <Portal><Dialog visible={selected!==null} onDismiss={()=>setSelected(null)}>
   <Dialog.Title>{`Usar ${selected?.name??noun}`}</Dialog.Title>
   <Dialog.Content><Text>{kind==='material'?'Se reemplazarán nombre, descripción, unidad, costo, precio, tienda y garantía del borrador. Cantidad, origen, estado, nota y fecha de compra se conservan.':'Se reemplazará solo el nombre de la tienda de compra.'}</Text>
    {selected&&!resource.loading&&!resource.error&&!currentSelection?<Text accessibilityRole="alert">La ficha seleccionada cambió o ya no está disponible. Vuelve sin cambios y elige una opción del catálogo actualizado.</Text>:null}
    {selected?.store_id&&!resource.data?.items.some(t=>t.id===selected.store_id&&t.kind==='store'&&!t.is_archived)?<Text>La tienda predeterminada ya no está disponible. La compra quedará sin tienda; puedes elegir otra o escribirla.</Text>:null}
   </Dialog.Content>
   <Dialog.Actions><ActionButton onPress={()=>setSelected(null)}>Volver sin cambios</ActionButton><ActionButton disabled={disabled||resource.loading||!!resource.error||!currentSelection} onPress={()=>{if(currentSelection&&!disabled&&!resource.loading&&resource.data&&!resource.error){onSelect(currentSelection,resource.data.items);setSelected(null);setOpen(false);}}}>Copiar al borrador</ActionButton></Dialog.Actions>
  </Dialog></Portal>
 </>;
}
