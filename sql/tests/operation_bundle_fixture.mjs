import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
export const operationModules=['19_fichas_clientes_vehiculos.sql','20_foto_principal_vehiculo.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql','23_aviso_terminacion.sql','24_equipo_invitaciones.sql'];
export const operationSql=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
export async function operationFixture(){
 const f=await createCatalogFixture();try{
  await f.db.exec(`reset role;alter table auth.users add column email text;alter table auth.users add column email_confirmed_at timestamptz;alter table auth.users add column is_anonymous boolean default false;update auth.users set email=id::text||'@example.com',email_confirmed_at=now();create schema storage authorization postgres;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
  for(const n of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql'])await f.db.exec(operationSql(n));
  return f;
 }catch(e){await f.db.close();throw e;}
}
