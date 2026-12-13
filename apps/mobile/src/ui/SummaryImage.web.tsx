import {forwardRef,useImperativeHandle} from 'react';
import {View,Text} from 'react-native';
import {checkedSummaryFile} from '../domain/share-files';
import type {SummaryImageHandle,SummaryImageProps} from './SummaryImage.native';
export const SummaryImage=forwardRef<SummaryImageHandle,SummaryImageProps>(function SummaryImage({lines,page,total},ref){
 useImperativeHandle(ref,()=>({async capture(){
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=170+lines.length*38;
  const c=canvas.getContext('2d');if(!c)throw Error('Image unavailable');
  c.fillStyle='#ffffff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#111111';c.font='bold 34px sans-serif';c.fillText('Resumen del trabajo',54,60);
  c.font='26px monospace';lines.forEach((line,i)=>c.fillText(line,54,115+i*38,972));c.fillStyle='#555555';c.font='22px sans-serif';c.fillText(`Página ${page+1} de ${total} · Información para el cliente`,54,canvas.height-24,972);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('Image unavailable')),'image/png'));
  return checkedSummaryFile(new Uint8Array(await blob.arrayBuffer()));
 }}),[lines,page,total]);
 return <View style={{backgroundColor:'#ffffff',padding:16,width:'100%'}}><Text style={{color:'#111111',fontSize:16,fontWeight:'bold'}}>Resumen del trabajo</Text><Text style={{color:'#111111',fontSize:12,lineHeight:18,fontFamily:'monospace',marginVertical:16}}>{lines.join('\n')}</Text><Text style={{color:'#555555',fontSize:11}}>Página {page+1} de {total} · Información para el cliente</Text></View>;
});
