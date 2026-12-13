import type {BusinessExport} from './business-report';
import {exportDocument} from './business-report';
export function createExportRuntime(){return {async save(snapshot:BusinessExport){
 const file=new Blob([exportDocument(snapshot)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(file);
 try{const a=document.createElement('a');a.href=url;a.download='registros-negocio.json';a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
 return 'download_requested' as const;
}};}
