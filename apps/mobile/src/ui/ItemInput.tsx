import type { Ref } from 'react';
import { FieldInput } from './forms';

export function ItemInput({label,value,onChange,locked,decimal=false,multiline=false,maxLength=2000,error,inputRef,validationAttempt,helper}: {
  label:string; value:string; onChange:(value:string)=>void; locked:boolean; decimal?:boolean; multiline?:boolean; maxLength?:number; error?:string; helper?:string;
  inputRef?:Ref<{focus:()=>void}>; validationAttempt?:number;
}) {
  return <FieldInput inputRef={inputRef} validationAttempt={validationAttempt} label={label} value={value} onChangeText={onChange}
    disabled={locked} keyboardType={decimal?'decimal-pad':'default'} multiline={multiline} maxLength={maxLength} message={error} helper={helper}/>;
}
