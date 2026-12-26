import {View} from 'react-native';
import {Text} from 'react-native-paper';
import {DiscardUnsavedCopyButton} from './DiscardUnsavedCopyButton';
import {styles} from './shared';
import {longTextWrap} from './text-wrap';
type Fields={name:string;description:string;price:string;warrantyMonths:string;coverage:string;exclusions:string;cost?:string;unit?:string;storeId?:string;phone?:string;address?:string};
export function CatalogConflictCopy({fields,kind,onClose,focusReturnId}:{fields:Fields;kind:'service'|'store'|'material';onClose:()=>void;focusReturnId:string}){
 const entries:[string,string|undefined][]=[['Nombre',fields.name],['Descripción',fields.description],...(kind==='store'?[['Teléfono',fields.phone],['Domicilio',fields.address]] as [string,string|undefined][]:[['Precio',fields.price],...(kind==='material'?[['Costo',fields.cost],['Unidad',fields.unit],['Ficha de tienda',fields.storeId]] as [string,string|undefined][]:[]),['Garantía (meses)',fields.warrantyMonths],['Cobertura',fields.coverage],['Exclusiones',fields.exclusions]] as [string,string|undefined][])];
 const copy=entries.filter(([,v])=>!!v).map(([label,v])=>label+': '+v).join('\n');
 return <View style={styles.gap}><Text variant="titleMedium">Tu borrador sin guardar</Text><Text>Esta copia solo permanece en esta pantalla. Puedes seleccionar y copiar los datos antes de salir. Para seguir editando, descarta la copia cuando ya no la necesites.</Text><Text selectable style={longTextWrap}>{copy}</Text><DiscardUnsavedCopyButton onDiscard={onClose} focusReturnId={focusReturnId}/></View>;
}
