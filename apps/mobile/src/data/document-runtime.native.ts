import {Directory,File,Paths} from 'expo-file-system';
import {CryptoDigestAlgorithm,digest} from 'expo-crypto';
import * as Sharing from 'expo-sharing';
import {ItemError} from '../domain/job-items';
import {validatePdf} from './document-pdf';
import type {DocumentRuntime} from './document-runtime-types';
export function createDocumentRuntime():DocumentRuntime{return {async save(scope,file){
 validatePdf(scope,file);if(!await Sharing.isAvailableAsync())throw new ItemError('SHARE_UNAVAILABLE');
 const hash=Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256,new Uint8Array(file.bytes))),b=>b.toString(16).padStart(2,'0')).join('');
 const folder=new Directory(Paths.cache,'work-documents',scope.actorId,scope.businessId,scope.jobId,hash);folder.create({intermediates:true,idempotent:true});const target=new File(folder,file.name);
 if(!target.exists)target.write(file.bytes);else {const bytes=await target.bytes();if(bytes.length!==file.bytes.length||bytes.some((v,i)=>v!==file.bytes[i]))throw new ItemError('INVALID_FILE');}
 await Sharing.shareAsync(target.uri,{mimeType:file.mime,dialogTitle:'Guardar o compartir PDF'});return 'unconfirmed';
}};}
