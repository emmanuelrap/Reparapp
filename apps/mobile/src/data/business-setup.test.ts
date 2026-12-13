import test from 'node:test';
import assert from 'node:assert/strict';
import {BusinessSetupService,SetupJournal} from './business-setup';
import {normalizeOwnerSetup,normalizeSectorChange,type OwnerSetup} from '../domain/business-setup';
import {repairSectors,isRepairSector,sectorPreset,assetLabel} from '../domain/repair-sectors';
import {normalizeRequest} from '../domain/request';
import {normalizeRecordRequest} from '../domain/customer-records';
import type {WorkshopReadPort} from './workshop-read';
import {defaultSettings,type BusinessSettings} from '../domain/business-settings';
const actor='00000000-0000-4000-8000-000000000001',biz='00000000-0000-4000-8000-000000000002',op='00000000-0000-4000-8000-000000000003';
const request:OwnerSetup={operation_key:op,name:' Ana ',username:'ana_owner',business_name:' Reparaciones ',sector:'mobile',timezone:'America/Mazatlan'};
test('27 bounded presets, typed vocabulary and immutable legacy vehicle fallback',()=>{
 assert.equal(repairSectors.length,27);assert.equal(new Set(repairSectors.map(x=>x.id)).size,27);assert.equal(isRepairSector('clinic'),false);assert.equal(sectorPreset('drone').assetKind,'device');assert.equal(assetLabel({}),'Vehículo');assert.equal(assetLabel({asset_kind:'item'}),'Artículo');
});
test('owner setup validates whitelist, username, Unicode lengths and timezone',()=>{
 assert.equal(normalizeOwnerSetup(request).name,'Ana');for(const patch of [{role:'owner'},{business_id:biz},{sector:'clinic'},{username:'BAD USER'},{timezone:'bad/zone'},{name:'😀'.repeat(201)}])assert.throws(()=>normalizeOwnerSetup({...request,...patch} as OwnerSetup));
 assert.throws(()=>normalizeSectorChange({business_id:biz,operation_key:op,sector:'mobile',expected_version:0}));
});
test('optional business phone normalizes but never changes legacy canonical intent',()=>{
 assert.equal('contact_phone' in normalizeOwnerSetup(request),false);
 assert.equal(normalizeOwnerSetup({...request,contact_phone:'  +52 (311) 555-0100  '}).contact_phone,'+52 (311) 555-0100');
 assert.equal(normalizeOwnerSetup({...request,contact_phone:' '}).contact_phone,null);
 for(const contact_phone of ['no','123','1'.repeat(16),'+52 ext 123','+'.repeat(41),12])assert.throws(()=>normalizeOwnerSetup({...request,contact_phone} as OwnerSetup));
});
test('contact uses existing settings and exact receipt on retry after partial completion',async()=>{
 let creations=0,settingsWrites=0,created=false;const cores:unknown[]=[],phones:unknown[]=[];
 const port:WorkshopReadPort={read:async()=>({data:null,error:null}),rpc:async(_name,r)=>{
  cores.push(r);if(!created){created=true;creations++;}return {data:{ok:true,replayed:cores.length>1,data:{business_id:biz,actor_id:actor,sector:'mobile'}},error:null};
 }};
 const settings={write:async(_scope:unknown,r:{fields:ReturnType<typeof defaultSettings>})=>{phones.push(r);settingsWrites++;if(settingsWrites===1)throw Error('response lost');return {business_id:biz,name:'Reparaciones',timezone:'America/Mazatlan',currency:'MXN',version:1,fields:r.fields} as BusinessSettings;}};
 const service=new BusinessSetupService(port,async()=>actor,settings);
 const input={...request,contact_phone:'3115550100'};
 await assert.rejects(service.complete(actor,input),{code:'CONTACT_PENDING'});await service.complete(actor,input);
 assert.equal(creations,1);assert.deepEqual(cores[0],normalizeOwnerSetup(request));assert.deepEqual(phones[0],phones[1]);assert.equal('contact_phone' in (cores[0] as object),false);
 const old=new BusinessSetupService(port,async()=>actor);await old.complete(actor,request);await assert.rejects(old.complete(actor,input),{code:'SETUP_REQUIRED'});
});
test('journals freeze exact intent, isolate actors and refuse corrupt or mismatched clear',async()=>{
 const values=new Map<string,string>(),storage={getItem:async(k:string)=>values.get(k)??null,setItem:async(k:string,v:string)=>{values.set(k,v);},removeItem:async(k:string)=>{values.delete(k);}};
 const journal=new SetupJournal(storage,normalizeOwnerSetup,'owner');await journal.write(actor,request);assert.deepEqual(await journal.read(actor),normalizeOwnerSetup(request));assert.equal(await journal.read(biz),null);
 await assert.rejects(journal.write(actor,{...request,name:'Other'}));await assert.rejects(journal.clear(actor,biz));await journal.clear(actor,op);assert.equal(await journal.read(actor),null);values.set('setup-v1:owner:'+actor+':','{broken');await assert.rejects(journal.read(actor));
 const sectors=new SetupJournal(storage,normalizeSectorChange,'sector');await assert.rejects(sectors.write(actor,{business_id:biz,operation_key:op,sector:'drone',expected_version:1},actor));
});
test('setup service checks actor both sides, response scope and sanitized errors',async()=>{
 let current:string|null=actor,data:unknown={ok:true,replayed:false,data:{business_id:biz,actor_id:actor,sector:'mobile'}},changeActor=false,code='';
 const port:WorkshopReadPort={read:async()=>({data:null,error:null}),rpc:async()=>{if(changeActor)current=biz;return {data,error:code?{code:'P0001',message:code}:null};}};
 const service=new BusinessSetupService(port,async()=>current);assert.equal((await service.complete(actor,request)).business_id,biz);
 current=biz;await assert.rejects(service.complete(actor,request),/ACCESS_DENIED/);current=actor;changeActor=true;await assert.rejects(service.complete(actor,request),/SESSION_CHANGED/);changeActor=false;current=actor;
 data=null;await assert.rejects(service.read(actor,biz),/INVALID_DATA/);data={business_id:actor,sector:'mobile',version:1};await assert.rejects(service.read(actor,biz),/INVALID_DATA/);code='USERNAME_TAKEN';await assert.rejects(service.complete(actor,request),/USERNAME_TAKEN/);code='private diagnostic';await assert.rejects(service.complete(actor,request),/REMOTE_ERROR/);
});
test('setup does not classify a rejection from a different session as definitive',async()=>{
 let current:string|null=actor;
 const port:WorkshopReadPort={read:async()=>({data:null,error:null}),rpc:async()=>{current=biz;return {data:null,error:{code:'P0001',message:'USERNAME_TAKEN'}};}};
 const service=new BusinessSetupService(port,async()=>current);
 await assert.rejects(service.complete(actor,request),{code:'SESSION_CHANGED'});
});
test('typed intake preserves legacy canonical request and rejects invalid asset metadata',()=>{
 const r={business_id:biz,operation_key:op,customer:{mode:'new',name:'Cliente'},vehicle:{mode:'new',description:'Dispositivo'},intake_reason:'No enciende'};
 const old=normalizeRequest(r);assert.equal('asset_kind' in old.vehicle,false);const typed=normalizeRequest({...r,vehicle:{...r.vehicle,asset_kind:'device',serial_number:' SN-1 '}});assert.equal(typed.vehicle.mode==='new'&&typed.vehicle.serial_number,'SN-1');
 for(const patch of [{asset_kind:'patient'},{asset_kind:'device',plate:'123'},{serial_number:'x'.repeat(101)}])assert.throws(()=>normalizeRequest({...r,vehicle:{...r.vehicle,...patch}}));
 assert.throws(()=>normalizeRequest({...r,vehicle:{mode:'existing',id:actor,asset_kind:'device'}}));
});
test('record edits accept bounded serial only for assets and reject null fields',()=>{
 const r={business_id:biz,operation_key:op,record_id:actor,kind:'vehicle' as const,expected_version:1,fields:{description:'Dron',brand:null,model:null,plate:null,internal_note:null,serial_number:' S1 '}};
 assert.equal(normalizeRecordRequest(r).fields.serial_number,'S1');assert.throws(()=>normalizeRecordRequest({...r,fields:null as never}));assert.throws(()=>normalizeRecordRequest({...r,fields:{...r.fields,asset_kind:'device'}}));assert.throws(()=>normalizeRecordRequest({...r,fields:{...r.fields,serial_number:'s'.repeat(101)}}));
});
