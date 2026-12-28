import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BusinessLocations } from '../data/business-locations';
import { BusinessSettingsService } from '../data/business-settings';
import { SetupJournal } from '../data/business-setup';
import type { WorkshopReadPort } from '../data/workshop-read';
import { ItemError } from './job-items';
import * as locations from './business-locations';
import * as settings from './business-settings';

const scope = {actorId:'11111111-1111-4111-8111-111111111111',businessId:'22222222-2222-4222-8222-222222222222'};
const locationCopy = 'No pudimos consultar los locales. Vuelve a consultar para obtener información vigente.';
const lifecycleCopy = 'No se pudo consultar el estado de los locales. Vuelve a consultar para obtener información vigente.';
const settingsCopy = 'No pudimos consultar los ajustes. Vuelve a consultar para obtener información vigente.';
const locationRead = (e: unknown) => ((locations as unknown as {locationReadError?: (e:unknown)=>string}).locationReadError ?? locations.locationError)(e);
const lifecycleRead = (e: unknown) => ((locations as unknown as {lifecycleReadError?: (e:unknown)=>string}).lifecycleReadError ?? locations.lifecycleError)(e);
const settingsRead = (e: unknown) => ((settings as unknown as {settingsReadError?: (e:unknown)=>string}).settingsReadError ?? settings.settingsError)(e);
const port = (mode: 'network'|'invalid'|'throw'): WorkshopReadPort => ({
  read: async () => assert.fail('Only the consultation RPC is authorized'),
  rpc: async () => {
    if (mode==='throw') throw new TypeError('synthetic transport failure');
    return mode==='network' ? {data:null,error:{code:'NETWORK'}} : {data:null,error:null};
  },
});
const capture = async (load:()=>Promise<unknown>) => {
  try { await load(); }
  catch (e) { return e; }
  assert.fail('Expected a synthetic read rejection');
};
const journal = (fail=false) => new SetupJournal<locations.LocationRequest>({
  getItem:async()=>{if(fail)throw new Error('synthetic local read failure');return null;},
  setItem:async()=>assert.fail('No journal write authorized'),
  removeItem:async()=>assert.fail('No journal clear authorized'),
},locations.normalizeLocationRequest,'synthetic-admin-read');

test('snapshot query with a null real journal does not promise an operation', async () => {
  for (const mode of ['network','invalid','throw'] as const) {
    const service=new BusinessLocations(port(mode),async()=>scope.actorId),pending=journal();
    assert.equal(await pending.read(scope.actorId,scope.businessId),null);
    const e=await capture(()=>Promise.all([service.read(scope),pending.read(scope.actorId,scope.businessId)]));
    if(mode==='throw') assert(e instanceof TypeError);
    else assert(e instanceof ItemError&&e.code===(mode==='network'?'REMOTE_ERROR':'INVALID_DATA'));
    assert.equal(locationRead(e),locationCopy);
  }
  for (const e of [undefined,null,new Error('unknown')]) assert.equal(locationRead(e),locationCopy);
});

test('lifecycle reads use consultation copy rather than recovery of a close request', async () => {
  for (const mode of ['network','invalid','throw'] as const) {
    const service=new BusinessLocations(port(mode),async()=>scope.actorId);
    const e=await capture(()=>service.lifecycle(scope));
    if(mode==='throw') assert(e instanceof TypeError);
    else assert(e instanceof ItemError&&e.code===(mode==='network'?'REMOTE_ERROR':'INVALID_DATA'));
    assert.equal(lifecycleRead(e),lifecycleCopy);
  }
  assert.equal(lifecycleRead(new Error('unknown')),lifecycleCopy);
});

test('settings service reads do not promise a draft or a saved intention', async () => {
  for (const mode of ['network','invalid','throw'] as const) {
    const service=new BusinessSettingsService(port(mode),async()=>scope.actorId);
    const e=await capture(()=>service.read(scope));
    assert(e instanceof ItemError&&e.code===(mode==='invalid'?'INVALID_DATA':'REMOTE_ERROR'));
    assert.equal(settingsRead(e),settingsCopy);
  }
  for (const e of [undefined,null,new Error('unknown')]) assert.equal(settingsRead(e),settingsCopy);
});

test('settings query denial describes read access without imposing the owner edit rule', async () => {
  const service=new BusinessSettingsService(port('network'),async()=>null);
  const e=await capture(()=>service.read(scope));
  assert(e instanceof ItemError&&e.code==='ACCESS_DENIED');
  assert.equal(settingsRead(e),'No se pudo confirmar tu acceso a los ajustes de este negocio.');
  assert.equal(settings.settingsError(e),'Solo el propietario puede cambiar los ajustes. Comprueba tu acceso.');
});

test('specific causes and the compound journal recovery branch retain their messages', async () => {
  const goodPort:WorkshopReadPort={read:async()=>assert.fail('Only RPC reads'),rpc:async()=>({data:{business_id:scope.businessId,account_id:null,server_now:'2026-10-14T12:00:00Z',subscription:null,locations:[],candidates:[],used_locations:0},error:null})};
  const service=new BusinessLocations(goodPort,async()=>scope.actorId);
  const cause=await capture(()=>Promise.all([service.read(scope),journal(true).read(scope.actorId,scope.businessId)]));
  assert(cause instanceof ItemError&&cause.code==='STORAGE_ERROR');
  assert.equal(locationRead(cause),'No pudimos recuperar o conservar el intento. Reintenta sin borrarlo.');
  const cases=[
    ['ACCESS_DENIED','Solo el propietario autorizado puede administrar estos locales.'],
    ['SETUP_REQUIRED','La administración de locales todavía no está disponible.'],
  ];
  for (const [code,message] of cases) assert.equal(locationRead(new ItemError(code)),message);
  assert.equal(lifecycleRead(new ItemError('SETUP_REQUIRED')),'El cierre y la reapertura de locales todavía no están disponibles.');
  for (const [code,message] of [cases[0],['STORAGE_ERROR','No pudimos recuperar o conservar el intento. Reintenta sin borrarlo.']]) assert.equal(lifecycleRead(new ItemError(code)),message);
  for (const [code,message] of [
    ['AUTH_REQUIRED','Inicia sesión para continuar.'],
    ['SETUP_REQUIRED','Los ajustes del negocio aún no están habilitados. Si tienes un borrador, consérvalo y contacta a soporte.'],
    ['STORAGE_ERROR','No se pudo conservar o recuperar el borrador. Reintenta sin borrar datos.'],
  ]) assert.equal(settingsRead(new ItemError(code)),message);
});

test('operational errors continue to describe recovery and typed rejection', () => {
  assert.equal(locations.locationError(new ItemError('REMOTE_ERROR')),'No se confirmó el cambio. Conservamos el intento para reintentarlo sin duplicar locales.');
  assert.equal(locations.locationError(new ItemError('INVALID_DATA')),'No se confirmó el local solicitado. Conservamos el intento para comprobarlo.');
  assert.equal(locations.lifecycleError(new ItemError('LOCATION_HAS_PENDING_WORK')),'Antes de cerrar, entrega o cancela los trabajos pendientes y resuelve las reclamaciones abiertas.');
  assert.equal(settings.settingsError(new ItemError('REMOTE_ERROR')),'No se confirmó el guardado. Conserva el borrador y vuelve a intentarlo con los mismos datos.');
  assert.equal(settings.settingsError(new ItemError('VERSION_CONFLICT')),'Los ajustes cambiaron. Vuelve y conserva el borrador para consultar los ajustes actuales, o descarta tu borrador en otras opciones de edición.');
});

test('only the four consultation hooks connect to contextual formatters', () => {
  const l=readFileSync(new URL('../ui/BusinessLocationsScreen.tsx',import.meta.url),'utf8'),s=readFileSync(new URL('../ui/BusinessSettingsScreen.tsx',import.meta.url),'utf8');
  assert.equal(l.split('useRemoteResource(load,false,locationReadError)').length-1,2);
  assert.match(l,/useRemoteResource\(loadLifecycle,false,lifecycleReadError\)/);
  assert.match(l,/<AttentionReadState headingId=\{headingId\} loading=\{resource.loading\} error=\{resource.error\} onRetry=\{resource.retry\}/);
  assert.match(l,/\{error\?<DataState error=\{error\}\/>:null\}/);assert.match(l,/onPress=\{\(\)=>\{if\(Platform\.OS==='web'\)saveOrigin\.current=document\.activeElement;void save\(\);\}\}>Comprobar local pendiente/);
  assert.match(s,/useRemoteResource\(load,false,settingsReadError\)/);
  assert.match(s,/setError\(settingsError\(e\)\)/);
});
