import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('all legacy workshop writes and catalog reads use the common bounded RPC adapter',()=>{
 const source=readFileSync(new URL('./SupabaseAuthApp.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(source,/client\.rpc\(/);
 assert.doesNotMatch(source,/setTimeout\(.*controller\.abort/);
 for(const name of ['receive_asset_job','receive_job','edit_job_material','edit_job_service','add_job_item','update_job_followup','write_job_payment','read_service_catalog','write_service_catalog','read_supply_catalog','write_supply_catalog'])assert.ok(source.includes(`'${name}'`),name);
 assert.match(source,/operationPort\.rpc\('read_service_catalog',\{business_id:businessId\},signal\)/);
 assert.match(source,/operationPort\.rpc\('read_supply_catalog',\{business_id:businessId\},signal\)/);
 assert.doesNotMatch(source,/await client\.auth\.getUser\(\)/);
});

test('media listing propagates cancellation into the bounded transport and keeps its error family',()=>{
 const source=readFileSync(new URL('../data/supabase-media-port.ts',import.meta.url),'utf8');
 assert.match(source,/withRequestDeadline\(fn,signal,60000\)/);
 assert.match(source,/WorkshopReadError \? new MediaError\('REMOTE'\)/);
 assert.match(source,/async list\(s, signal\).*bounded\(abortSignal =>.*abortSignal\(abortSignal\),signal\)/);
 assert.match(source,/async actor\(\).*bounded\(\(\) => client\.auth\.getUser\(\)\)/);
});

test('closed job without materials does not instruct users to add a forbidden item',()=>{
 const source=readFileSync(new URL('./MaterialEditor.tsx',import.meta.url),'utf8');
 assert.match(source,/closed\?'No se registraron insumos en este trabajo\.'/);
 assert.doesNotMatch(source,/entrega del vehículo/);
});
