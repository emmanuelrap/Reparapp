import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {inventory,verify} from './verify-storage-backup.mjs';
test('reconciles restored binary files; rejects missing, extra and same-size changes',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'trabajos-storage-'));
 try{
  const source=path.join(root,'source'),restored=path.join(root,'restored');
  for(const dir of [source,restored]){
   await mkdir(path.join(dir,'workshop-media'),{recursive:true});
   await writeFile(path.join(dir,'workshop-media','a.jpg'),Buffer.from([255,216,255,217]));
   await writeFile(path.join(dir,'workshop-media','b.mp4'),Buffer.from([0,0,0,8,102,116,121,112]));
  }
  const expected=await inventory(source);
  assert.deepEqual(await verify(restored,expected),{expected:2,restored:2,missing:0,extra:0,changed:0});
  await writeFile(path.join(restored,'workshop-media','a.jpg'),Buffer.from([255,216,254,217]));
  await rm(path.join(restored,'workshop-media','b.mp4'));
  await writeFile(path.join(restored,'workshop-media','extra'),Buffer.alloc(0));
  assert.deepEqual(await verify(restored,expected),{expected:2,restored:2,missing:1,extra:1,changed:1});
  await assert.rejects(verify(restored,[expected[0],expected[0]]),/Inventario inválido/);
 }finally{
  const base=await realpath(tmpdir()), target=await realpath(root);
  if(path.dirname(target)!==base||!path.basename(target).startsWith('trabajos-storage-'))throw new Error('Directorio temporal inesperado.');
  await rm(target,{recursive:true,force:true});
 }
});
