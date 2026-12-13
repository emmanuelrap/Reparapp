import { typography } from '../theme/tokens';
import { Accordion } from './Accordion';
import {Platform,View} from 'react-native';
import {RadioItem} from './RadioItem';
import {useEffect,useMemo,useRef,useState} from 'react';
import {List,Text} from 'react-native-paper';
import {SearchInput} from './SearchInput';
import {FieldFeedback} from './forms';
import {filterTimezones,timezoneOptions} from '../domain/timezones';
export function TimezonePicker({value,onChange,locked=false,errorMessage,validationAttempt}:{value:string;onChange:(value:string)=>void;locked?:boolean;errorMessage?:string;validationAttempt?:number}){
 const [term,setTerm]=useState(''),[expanded,setExpanded]=useState(false);
 const container=useRef<View>(null),restoreFocus=useRef(false);
 useEffect(()=>{if(!errorMessage||locked)return;setExpanded(true);if(Platform.OS==='web'){const node=container.current as unknown;if(node instanceof HTMLElement)node.querySelector<HTMLElement>('[role="button"]')?.focus();}},[errorMessage,validationAttempt]);
 useEffect(()=>{
  if(expanded||!restoreFocus.current)return;
  restoreFocus.current=false;
  if(Platform.OS==='web'){
   const node=container.current as unknown;
   if(node instanceof HTMLElement)node.querySelector<HTMLElement>('[role="button"]')?.focus();
  }
 },[expanded,value]);
 const options=useMemo(()=>timezoneOptions(value),[value]);const rows=filterTimezones(options,term);
 return <View ref={container}><Accordion title="Zona horaria *" description={options.find(x=>x.id===value)?.label??'Seleccionar zona horaria'} titleNumberOfLines={0} descriptionNumberOfLines={0} descriptionStyle={typography.bodySmall} expanded={expanded} onPress={()=>setExpanded(v=>!v)}>
 {errorMessage?<FieldFeedback type="error" accessibilityRole="alert" accessibilityLiveRegion="polite">{errorMessage}</FieldFeedback>:null}
 <SearchInput accessibilityLabel="Buscar zona horaria" placeholder="Ciudad o zona: Tepic, Cancún…" value={term} onChangeText={setTerm}/>
 {locked?<Text>Hay un guardado pendiente. La zona no se puede cambiar hasta confirmar el resultado.</Text>:null}
 <View role="radiogroup" accessibilityLabel="Zona horaria">{rows.slice(0,30).map(x=><RadioItem key={x.id} label={x.label} value={x.id} status={value===x.id?'checked':'unchecked'} disabled={locked} onPress={()=>{if(!locked){restoreFocus.current=true;onChange(x.id);setExpanded(false);setTerm('');}}}/>)}</View>
 {rows.length>30?<Text>Hay más zonas. Escribe una ciudad o región para acotar la lista.</Text>:null}
 {!rows.length?<Text>No hay coincidencias. Busca otra ciudad o el nombre de la zona.</Text>:null}
 </Accordion></View>;
}
