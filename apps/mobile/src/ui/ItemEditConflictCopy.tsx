import {materialStatusLabels} from './material-status-labels';
import {View} from 'react-native';import {Text} from 'react-native-paper';import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';import {styles} from './shared';import {longTextWrap} from './text-wrap';import type {ServiceEditFields} from '../domain/service-edit';import type {MaterialEditFields} from '../domain/material-edit';
export function itemEditConflictText(fields:ServiceEditFields|MaterialEditFields,kind:'service'|'material'){
 const f=fields as MaterialEditFields&ServiceEditFields;
 const values:[string,string|undefined][]=[['Nombre',f.name],['Descripción',f.description],[kind==='material'?'Precio unitario (MXN)':'Mano de obra (MXN)',f.price],['Nota',f.note],...(kind==='material'?[['Cantidad',f.quantity],['Unidad',f.unit],['Costo unitario (MXN)',f.cost],['Tienda',f.store],['Fecha de compra',f.purchasedOn],['Aportado por',f.suppliedBy==='customer'?'Cliente':'Negocio'],['Estado del insumo',materialStatusLabels[f.materialStatus]]] as [string,string|undefined][]:(f.templateId===undefined?[]:[['Tipo de servicio',f.templateId?'Del catálogo':'Personalizado']]) as [string,string|undefined][]),['Garantía (meses)',f.warrantyMonths],['Cobertura',f.coverage],['Exclusiones',f.exclusions]];
 return values.filter(([,v])=>!!v).map(([k,v])=>k+': '+v).join('\n');
}
export function ItemEditConflictCopy({fields,kind,onClose,focusReturnId}:{fields:ServiceEditFields|MaterialEditFields;kind:'service'|'material';onClose:()=>void;focusReturnId:string}){
 return <View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para seguir editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{itemEditConflictText(fields,kind)}</Text><DiscardUnsavedCopyButton onDiscard={onClose} focusReturnId={focusReturnId}/></View>;
}
