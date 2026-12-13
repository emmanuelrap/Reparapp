import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';
export async function createLocationFixture({lifecycle=false}={}){
 const fixture=await createCatalogFixture();const {db,c}=fixture;
 try{
  await db.exec(`reset role;alter table auth.users add column email text;alter table auth.users add column email_confirmed_at timestamptz;alter table auth.users add column is_anonymous boolean default false;update auth.users set email=id::text||'@example.com',email_confirmed_at=now();insert into public.profiles(id,name) values('${c}','Other owner');create schema storage authorization postgres;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
  const modules=['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql','23_aviso_terminacion.sql','24_equipo_invitaciones.sql','25_diagnostico_busqueda.sql','26_registro_giros_reparacion.sql','33_suscripciones_simuladas.sql','34_locales_cupos.sql'];
  if(lifecycle)modules.push('27_reclamaciones_garantia.sql','35_cierre_reapertura_locales.sql');
  for(const name of modules)await db.exec(readFileSync(new URL('../'+name,import.meta.url),'utf8'));
  return fixture;
 }catch(e){await db.close();throw new Error(e.message+' '+(e.detail??'')+' '+(e.where??''));}
}
