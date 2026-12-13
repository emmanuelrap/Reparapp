import {forwardRef,useImperativeHandle,useRef} from 'react';
import {View,Text} from 'react-native';
import {captureRef,releaseCapture} from 'react-native-view-shot';
import {File} from 'expo-file-system';
import {checkedSummaryFile,type ShareFile} from '../domain/share-files';
export type SummaryImageHandle={capture:()=>Promise<ShareFile>};
export type SummaryImageProps={lines:string[];page:number;total:number};
export const SummaryImage=forwardRef<SummaryImageHandle,SummaryImageProps>(function SummaryImage({lines,page,total},ref){
 const view=useRef<View>(null);
 useImperativeHandle(ref,()=>({async capture(){
  if(!view.current)throw Error('Image not ready');
  const uri=await captureRef(view.current,{format:'png',quality:1,result:'tmpfile',width:1080});
  try{return checkedSummaryFile(await new File(uri).bytes());}finally{releaseCapture(uri);}
 }}),[lines,page,total]);
 // Fixed print layout, not interactive app typography; normal text preview remains scalable.
 return <View ref={view} collapsable={false} style={{backgroundColor:'#ffffff',padding:16,width:'100%'}}>
  <Text allowFontScaling={false} style={{color:'#111111',fontSize:16,fontWeight:'bold',marginBottom:16}}>Resumen del trabajo</Text>
  <Text allowFontScaling={false} style={{color:'#111111',fontSize:12,lineHeight:18,fontFamily:'monospace'}}>{lines.join('\n')}</Text>
  <Text allowFontScaling={false} style={{color:'#555555',fontSize:11,marginTop:16}}>Página {page+1} de {total} · Información para el cliente</Text>
 </View>;
});
