import { View } from 'react-native';
import { Text } from 'react-native-paper';
import type { ItemFields } from '../domain/job-items';
import { ActionButton } from './components';
import { styles } from './shared';
import {materialStatusLabels} from './material-status-labels';

export function MaterialOptions({suppliedBy,materialStatus,disabled,onSupplyChange,onStatusChange}: {
  suppliedBy:ItemFields['suppliedBy']; materialStatus:ItemFields['materialStatus']; disabled:boolean;
  onSupplyChange:(v:ItemFields['suppliedBy'])=>void; onStatusChange:(v:ItemFields['materialStatus'])=>void;
}) {
  return <><Text>Lo proporciona</Text><View style={styles.row}>
    {(['workshop','customer'] as const).map((value,index)=><ActionButton key={value} mode={suppliedBy===value?'contained-tonal':'outlined'}
      accessibilityLabel={`Lo proporciona: ${['Negocio','Cliente'][index]}${suppliedBy===value?', seleccionado':''}`} disabled={disabled} onPress={()=>onSupplyChange(value)}>{['Negocio','Cliente'][index]}</ActionButton>)}
  </View><Text>Estado del insumo</Text><View style={styles.row}>
    {(['pending','acquired','used'] as const).map(value=><ActionButton key={value} mode={materialStatus===value?'contained-tonal':'outlined'}
      accessibilityLabel={`Estado del insumo: ${materialStatusLabels[value]}${materialStatus===value?', seleccionado':''}`} disabled={disabled} onPress={()=>onStatusChange(value)}>{materialStatusLabels[value]}</ActionButton>)}
  </View></>;
}
