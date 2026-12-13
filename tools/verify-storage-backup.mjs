import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

async function digest(file) {
  const hash=createHash('sha256');
  let bytes=0;
  for await (const chunk of createReadStream(file)) {bytes+=chunk.length;hash.update(chunk);}
  return {bytes,sha256:hash.digest('hex')};
}

export async function inventory(root) {
  if (!(await lstat(root)).isDirectory()) throw new Error('La raíz debe ser un directorio real.');
  const items=[];
  async function walk(dir,relative) {
    for (const entry of await readdir(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name), key=relative?relative+'/'+entry.name:entry.name;
      if (entry.isDirectory()) await walk(file,key);
      else if (entry.isFile()) items.push({key,...await digest(file)});
      else throw new Error('Archivo especial o enlace no permitido en el respaldo.');
    }
  }
  await walk(root,'');
  items.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  return items;
}

export async function verify(root,expected) {
  if (!Array.isArray(expected)||expected.some(e=>!e||typeof e.key!=='string'||!Number.isSafeInteger(e.bytes)||e.bytes<0||!/^[a-f0-9]{64}$/.test(e.sha256))||new Set(expected.map(e=>e.key)).size!==expected.length)
    throw new Error('Inventario inválido.');
  const restored=await inventory(root), byKey=new Map(restored.map(e=>[e.key,e]));
  let missing=0, changed=0;
  for(const e of expected){const actual=byKey.get(e.key);if(!actual)missing++;else if(actual.bytes!==e.bytes||actual.sha256!==e.sha256)changed++;byKey.delete(e.key);}
  return {expected:expected.length,restored:restored.length,missing,extra:byKey.size,changed};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [, , action, root, manifest]=process.argv;
    if(action==='inventory'&&root&&!manifest)console.log(JSON.stringify(await inventory(root),null,2));
    else if(action==='verify'&&root&&manifest){
      const result=await verify(root,JSON.parse(await readFile(manifest,'utf8')));
      console.log(JSON.stringify(result));
      if(result.missing||result.extra||result.changed)process.exitCode=1;
    } else throw new Error('Uso: inventory DIRECTORIO | verify DIRECTORIO MANIFIESTO');
  } catch {console.error('No se pudo generar o comparar el inventario.');process.exitCode=2;}
}
