import { typography } from '../theme/tokens';
import { FieldFeedback as HelperText } from './forms';
import { Accordion } from './Accordion';
import {Platform,View} from 'react-native';
import {RadioItem} from './RadioItem';
import {useEffect,useRef,useState} from 'react';
import {List,Text} from 'react-native-paper';
import {SearchInput} from './SearchInput';
import {repairSectors,sectorPreset,type RepairSector} from '../domain/repair-sectors';
export function RepairSectorPicker({value,onChange,locked=false,errorMessage,validationAttempt}:{value:RepairSector|null;onChange:(v:RepairSector)=>void;locked?:boolean;errorMessage?:string;validationAttempt?:number}){
 const [expanded,setExpanded]=useState(false),host=useRef<View>(null);
 useEffect(()=>{if(!errorMessage||locked)return;setExpanded(true);if(Platform.OS==='web'){const node=host.current as unknown;if(node instanceof HTMLElement)node.querySelector<HTMLElement>('[role="button"]')?.focus();}},[errorMessage,validationAttempt]);
 const [term,setTerm]=useState('');const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const rows=repairSectors.filter(s=>clean(s.label).includes(clean(term)));
 return <View ref={host}><Accordion title={value?sectorPreset(value).label:'Seleccionar giro *'} description="Reparación y mantenimiento" titleNumberOfLines={0} descriptionNumberOfLines={0} descriptionStyle={typography.bodySmall} expanded={expanded||!!errorMessage} onPress={()=>setExpanded(v=>!v)}>
 {errorMessage?<HelperText type="error" accessibilityRole="alert">{errorMessage}</HelperText>:null}
 <SearchInput accessibilityLabel="Buscar giro del negocio" placeholder="Ejemplo: celulares, bicicletas…" value={term} onChangeText={setTerm} editable={!locked}/>
 {locked?<Text>Hay un guardado pendiente; el giro no puede cambiarse hasta confirmar el resultado.</Text>:null}
 <View role="radiogroup" accessibilityLabel="Giro del negocio">{['Vehículos','Dispositivos','Equipos','Artículos'].map(group=><List.Section key={group}>{rows.some(s=>s.group===group)?<List.Subheader>{group}</List.Subheader>:null}{rows.filter(s=>s.group===group).map(s=><RadioItem key={s.id} label={s.label} value={s.id} status={value===s.id?'checked':'unchecked'} disabled={locked} onPress={()=>onChange(s.id)}/>)}</List.Section>)}</View>
 {!rows.length?<Text>No hay coincidencias. Puedes elegir Otra reparación o mantenimiento.</Text>:null}
 </Accordion></View>;
}
