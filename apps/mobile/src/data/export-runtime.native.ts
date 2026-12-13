import {Directory,File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {randomUUID} from 'expo-crypto';
import type {BusinessExport} from './business-report';
import {exportDocument} from './business-report';
import {ItemError} from '../domain/job-items';
export function createExportRuntime(){return {async save(snapshot:BusinessExport){
 if(!await Sharing.isAvailableAsync())throw new ItemError('SHARE_UNAVAILABLE');
 const text=exportDocument(snapshot),folder=new Directory(Paths.cache,'business-export',snapshot.business_id,randomUUID());folder.create({intermediates:true,idempotent:true});
 const target=new File(folder,'registros-negocio.json');target.write(text);
 await Sharing.shareAsync(target.uri,{mimeType:'application/json',dialogTitle:'Guardar copia privada del negocio'});
 return 'share_unconfirmed' as const;
}};}
