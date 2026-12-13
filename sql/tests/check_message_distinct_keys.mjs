// Disposable local database only: distinct user intentions are not content-deduplicated.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogFixture} from './check_catalog_maintenance_runtime.mjs';

const {db,a,biz,op,asActor,call}=await createCatalogFixture();
const sql=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
try{
 await db.exec(`reset role;create schema storage authorization postgres;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.buckets owner to postgres;alter table storage.objects owner to postgres;alter table storage.objects enable row level security;
 grant usage on schema storage to postgres,anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;set role postgres;`);
 for(const name of ['14_fotos_videos.sql','18_catalogos_tiendas_refacciones.sql','19_fichas_clientes_vehiculos.sql','21_ajustes_taller.sql','22_historial_comunicaciones.sql'])await db.exec(sql(name));
 await asActor();
 const job=(await call('receive_job',{business_id:biz,operation_key:op(),customer:{mode:'new',name:'Cliente ficticio'},vehicle:{mode:'new',description:'Equipo ficticio'},intake_reason:'Revision'})).data.job_id;
 const first={business_id:biz,job_id:job,operation_key:op(),channel:'share',phone:'',content_text:'Mensaje ficticio',artifact:null};
 const second={...first,operation_key:op()};
 const a1=await call('prepare_customer_message',first),a2=await call('prepare_customer_message',second);
 assert.equal(a1.replayed,false);assert.equal(a2.replayed,false);assert.notEqual(a1.data.id,a2.data.id);assert.equal(a1.data.actor_user_id,a);assert.equal(a2.data.actor_user_id,a);
 assert.equal((await call('prepare_customer_message',first)).replayed,true);
 const page=await call('read_customer_messages',{business_id:biz,job_id:job});assert.equal(page.items.length,2);
 console.log('PASS distinct operation keys retain distinct preparations; replay of one key is idempotent (disposable DB).');
}catch(error){console.error(error);process.exitCode=1;}finally{await db.close();}
