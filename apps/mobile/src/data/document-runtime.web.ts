import {validatePdf} from './document-pdf';
import type {DocumentRuntime} from './document-runtime-types';
export function createDocumentRuntime():DocumentRuntime{return {async save(scope,file){
 validatePdf(scope,file);const blob=new Blob([new Uint8Array(file.bytes).buffer],{type:file.mime}),url=URL.createObjectURL(blob);
 try{const a=document.createElement('a');a.href=url;a.download=file.name;a.click();}
 finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
 return 'download_requested';
}};}
