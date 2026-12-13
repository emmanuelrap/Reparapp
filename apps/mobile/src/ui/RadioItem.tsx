import type {ComponentProps,KeyboardEvent} from 'react';
import {Platform,View} from 'react-native';
import {Icon,RadioButton,Text,TouchableRipple,useTheme} from 'react-native-paper';
import {layout,spacing} from '../theme';
import {handleRadioKey} from './radio-keyboard';

type Props=Pick<ComponentProps<typeof RadioButton.Item>,'label'|'value'|'status'|'disabled'|'onPress'|'accessibilityLabel'|'style'>;

// Selection remains controlled by the consumer; Paper keeps its native behavior.
export function RadioItem({label,value,status,disabled,onPress,accessibilityLabel=label,style}:Props){
 const theme=useTheme();
 if(Platform.OS!=='web')return <RadioButton.Item {...{label,value,status,disabled,onPress,accessibilityLabel,style}}/>;
 const checked=status==='checked';
 const keyboardProps={onKeyDown:(event:KeyboardEvent<HTMLElement>)=>handleRadioKey(event,!!disabled)};
 return <TouchableRipple {...keyboardProps} role="radio" aria-label={accessibilityLabel} aria-checked={checked}
  aria-disabled={!!disabled} disabled={disabled} onPress={onPress}>
  <View style={[{flexDirection:'row',alignItems:'center',minHeight:layout.touchTarget,
   paddingHorizontal:spacing.md,paddingVertical:spacing.sm,gap:spacing.sm},style]}>
   <Text variant="bodyLarge" style={{flex:1,color:disabled?theme.colors.onSurfaceDisabled:theme.colors.onSurface}}>{label}</Text>
   <View aria-hidden={true} pointerEvents="none"><Icon source={checked?'radiobox-marked':'radiobox-blank'} size={24}
    color={disabled?theme.colors.onSurfaceDisabled:theme.colors.primary}/></View>
  </View>
 </TouchableRipple>;
}
