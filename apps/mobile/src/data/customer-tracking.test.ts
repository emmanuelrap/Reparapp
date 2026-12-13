import test from 'node:test';import assert from 'node:assert/strict';import {incomingTracking,trackingLink,decodeTracking,readTracking} from './customer-tracking';import type {WorkshopReadPort} from './workshop-read';
const token='ab'.repeat(32);
test('tracking secret is a fragment; parser returns a clean URL and rejects extra or invalid parameters',()=>{
 const url=trackingLink('https://example.com/app/',token);assert.equal(new URL(url).search,'');assert.equal(incomingTracking(url)?.token,token);assert.equal(incomingTracking(url)?.cleanUrl,'https://example.com/app/');assert.equal(incomingTracking('https://example.com/#seguimiento=bad')?.token,null);assert.equal(incomingTracking(url+'&extra=x')?.token,null);assert.equal(incomingTracking('https://example.com/'),null);
 for(const base of ['http://example.com/','https://user:pass@example.com/','https://example.com/?tracking=x','not-url'])assert.throws(()=>trackingLink(base,token));assert.ok(trackingLink('http://localhost:8081/',token));
});
test('cancelled public tracking reads do not send or accept a late response',async()=>{
 const already=new AbortController();already.abort();let calls=0;
 const port={rpc:async()=>{calls++;return {data:null,error:null};}} as unknown as WorkshopReadPort;
 await assert.rejects(readTracking(port,token,already.signal),{code:'REMOTE_ERROR'});assert.equal(calls,0);
 let release!:()=>void,started!:()=>void;const controller=new AbortController(),waiting=new Promise<void>(resolve=>{started=resolve;});
 const delayed={rpc:async()=>{calls++;started();await new Promise<void>(resolve=>{release=resolve;});return {data:null,error:{code:'P0001'}};}} as unknown as WorkshopReadPort;
 const pending=readTracking(delayed,token,controller.signal);await waiting;controller.abort();release();
 await assert.rejects(pending,{code:'REMOTE_ERROR'});assert.equal(calls,1);
});
test('public view refuses private/unexpected fields, inconsistent money and malformed state',()=>{
 const d={business:'Negocio',asset:'Equipo',status:'new',planned_delivery_date:null,as_of:'2026-10-07T12:00:00Z',expires_at:'2026-10-14T12:00:00Z',estimate:null};assert.equal(decodeTracking(d).asset,'Equipo');
 for(const p of [{status:'bad'},{customer_phone:'123'},{planned_delivery_date:'2026-02-30'},{estimate:{revision:1,total_cents:100,currency:'MXN',created_at:d.as_of,response:null,lines:[{kind:'service',name:'x',unit:'servicio',quantity_milli:1000,unit_price_cents:200,line_total_cents:200}]}}])assert.throws(()=>decodeTracking({...d,...p}));
});
test('public estimate respects bounded item arithmetic without precision loss',()=>{
 const stamp='2026-10-07T12:00:00Z';
 const line={kind:'material',name:'Pieza',unit:'pieza',quantity_milli:1000000,unit_price_cents:100000000,line_total_cents:100000000000};
 const estimate={revision:1,total_cents:10000000000000,currency:'MXN',created_at:stamp,response:null,lines:Array.from({length:100},()=>({...line}))};
 const view={business:'Negocio',asset:'Equipo',status:'new',planned_delivery_date:null,as_of:stamp,expires_at:stamp,estimate};
 assert.equal(decodeTracking(view).estimate?.total_cents,estimate.total_cents);
 for(const patch of [{quantity_milli:1000001},{unit_price_cents:100000001},{quantity_milli:Number.MAX_SAFE_INTEGER,unit_price_cents:1000}]){
  const changed={...line,...patch};changed.line_total_cents=Math.round(changed.quantity_milli*changed.unit_price_cents/1000);
  assert.throws(()=>decodeTracking({...view,estimate:{...estimate,total_cents:changed.line_total_cents,lines:[changed]}}),{code:'INVALID_DATA'});
 }
});
