import type {ShareRuntime} from './share-runtime-types';
import {validateMediaScope} from '../domain/job-media';
import {validateShareFile} from '../domain/share-files';
// Keep files in memory. Never upload a private file to make a public sharing link.
export function createShareRuntime():ShareRuntime{
 return{async share(scope,file){
  validateMediaScope(scope);validateShareFile(file);
  const bytes=new Uint8Array(file.bytes).buffer;
  const local=new File([bytes],file.name,{type:file.mime});
  if(navigator.share&&navigator.canShare?.({files:[local]})){
   try{await navigator.share({files:[local],title:'Archivo del trabajo'});return'unconfirmed';}catch(e){if(e instanceof Error&&e.name==='AbortError')return'cancelled';throw e;}
  }
  const url=URL.createObjectURL(local);
  try{const a=document.createElement('a');a.href=url;a.download=file.name;a.click();}
  finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
  return'downloaded';
 }};
}
