import {Directory,File,Paths} from 'expo-file-system';
import {CryptoDigestAlgorithm,digest} from 'expo-crypto';
import * as Sharing from 'expo-sharing';
import {ItemError} from '../domain/job-items';
import {validateMediaScope} from '../domain/job-media';
import type {ShareRuntime} from './share-runtime-types';
import {validateShareFile} from '../domain/share-files';
export function createShareRuntime():ShareRuntime{
 return{async share(scope,file){
  validateMediaScope(scope);validateShareFile(file);
  if(!await Sharing.isAvailableAsync())throw new ItemError('SHARE_UNAVAILABLE');
  // Scoped app cache; leave bytes for the recipient app after the chooser returns.
  // OS cache eviction may remove it; the immutable source/summary text remains recoverable.
  const hash=Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256,new Uint8Array(file.bytes))),b=>b.toString(16).padStart(2,'0')).join('');
  const folder=new Directory(Paths.cache,'workshop-share',scope.actorId,scope.businessId,scope.jobId,hash);folder.create({intermediates:true,idempotent:true});
  const target=new File(folder,file.name);
  if(!target.exists)target.write(file.bytes);else{
   const stored=await target.bytes();if(stored.length!==file.bytes.length||stored.some((v,i)=>v!==file.bytes[i]))throw new ItemError('INVALID_FILE');
  }
  await Sharing.shareAsync(target.uri,{mimeType:file.mime,dialogTitle:'Compartir archivo del trabajo'});
  return'unconfirmed';
 }};
}
