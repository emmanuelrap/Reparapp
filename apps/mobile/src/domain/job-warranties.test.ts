import test from 'node:test';
import assert from 'node:assert/strict';
import {addWarrantyMonths,warrantyDates,warrantyDateLabel,type WarrantyContext,type WarrantyItem} from './job-warranties';
import {workshopDay} from './job-followup';
const item:WarrantyItem={kind:'service',service_status:'performed',purchased_on:null,warranty_months:6,warranty_coverage:'Mano de obra',warranty_exclusions:'Mal uso'};
const context:WarrantyContext={today:'2026-10-06',deliveredOn:'2026-04-06',deliveryReady:true};
test('month arithmetic clamps end of month and leap days without 30-day or cumulative drift',()=>{
 assert.equal(addWarrantyMonths('2026-01-31',1),'2026-02-28');assert.equal(addWarrantyMonths('2024-01-31',1),'2024-02-29');
 assert.equal(addWarrantyMonths('2026-01-31',2),'2026-03-31');assert.equal(addWarrantyMonths('2024-02-29',12),'2025-02-28');
 assert.equal(addWarrantyMonths('2026-12-31',2),'2027-02-28');assert.equal(addWarrantyMonths('2000-01-31',1),'2000-02-29');assert.equal(addWarrantyMonths('2100-01-31',1),'2100-02-28');
 assert.equal(addWarrantyMonths('0001-01-31',1),'0001-02-28');assert.equal(addWarrantyMonths('2026-01-01',120),'2036-01-01');
});
test('invalid dates/durations and range overflow never produce guessed expiry',()=>{
 for(const date of ['2026-02-30','2026-1-01','2026-10-06T12:00:00Z','0000-01-01'])assert.equal(addWarrantyMonths(date,6),null);
 for(const months of [-1,121,1.1,NaN,Infinity])assert.equal(addWarrantyMonths('2026-01-01',months),null);
 assert.equal(addWarrantyMonths('9999-12-31',1),null);assert.equal(warrantyDates({...item,warranty_months:121},context).status,'needs_review');
});
test('labor starts on real delivery only; requested service cannot be claimed performed by job delivery',()=>{
 assert.equal(warrantyDates(item,{...context,deliveredOn:null}).status,'pending_start');
 assert.equal(warrantyDates(item,{...context,deliveredOn:'2026-04-06',deliveryReady:false}).status,'delivery_unavailable');
 assert.equal(warrantyDates(item,{...context,deliveryReady:false}).start,null);
 const requested=warrantyDates({...item,service_status:'requested'},context);assert.equal(requested.status,'pending_service');assert.equal(requested.start,null);assert.equal(requested.expiresOn,null);
 assert.equal(warrantyDates({...item,service_status:undefined},context).status,'pending_service');
});
test('component starts from purchase regardless of delivery, origin or installation progress',()=>{
 const part={...item,kind:'material' as const,purchased_on:'2026-04-01'};
 const r=warrantyDates(part,{...context,deliveryReady:false,deliveredOn:'2026-08-30'});assert.equal(r.start,'2026-04-01');assert.equal(r.expiresOn,'2026-10-01');assert.equal(r.status,'expired');
 assert.equal(warrantyDates({...part,purchased_on:null},context).status,'pending_start');
});
test('unknown warranty is not no coverage; zero months is explicit and creates no positive period',()=>{
 assert.equal(warrantyDates({...item,warranty_months:null,warranty_coverage:null,warranty_exclusions:null},context).status,'unspecified');
 const pending=warrantyDates({...item,warranty_months:null},context);assert.equal(pending.status,'pending_duration');assert.deepEqual(pending.missing,['Duración en meses']);assert.equal(pending.expiresOn,null);
 const zero=warrantyDates({...item,warranty_months:0},context);assert.equal(zero.status,'zero_months');assert.equal(zero.expiresOn,null);assert.equal(zero.daysRemaining,null);
});
test('last calendar date inclusive, next date expired; no guessed soon threshold',()=>{
 const r=warrantyDates(item,context);assert.equal(r.status,'expires_today');assert.equal(r.expiresOn,'2026-10-06');assert.equal(r.daysRemaining,0);
 assert.equal(warrantyDates(item,{...context,today:'2026-10-05'}).status,'within_period');assert.equal(warrantyDates(item,{...context,today:'2026-10-05'}).daysRemaining,1);
 assert.equal(warrantyDates(item,{...context,today:'2026-10-07'}).status,'expired');assert.equal(warrantyDates(item,{...context,today:'2026-10-07'}).daysRemaining,-1);
});
test('future/malformed purchase or delivery and unknown local clock require manual review',()=>{
 for(const start of ['2026-10-07','2026-02-30']){const r=warrantyDates(item,{...context,deliveredOn:start});assert.equal(r.status,'needs_review');assert.equal(r.expiresOn,null);}
 assert.equal(warrantyDates(item,{...context,today:''}).status,'needs_review');
 assert.equal(warrantyDates({...item,kind:'material',purchased_on:'2026-10-07'},context).status,'needs_review');
});
test('workshop date independent of device timezone or DST-sized days; expiry respects local day',()=>{
 const now=new Date('2026-10-07T06:59:59Z'),today=workshopDay(now,'America/Mazatlan');assert.equal(today,'2026-10-06');assert.equal(warrantyDates(item,{...context,today}).status,'expires_today');
 const next=workshopDay(new Date('2026-10-07T07:00:00Z'),'America/Mazatlan');assert.equal(next,'2026-10-07');assert.equal(warrantyDates(item,{...context,today:next}).status,'expired');
 const dst=warrantyDates({...item,warranty_months:1},{today:workshopDay(new Date('2026-03-08T12:00:00Z'),'America/New_York'),deliveredOn:'2026-03-07',deliveryReady:true});assert.equal(dst.daysRemaining,30);
});
test('calculation is read-only, uses each line snapshot and does not extend other guarantees',()=>{
 const before=JSON.stringify(item),ctx=JSON.stringify(context);const old=warrantyDates(item,context);warrantyDates({...item,warranty_months:12},context);
 assert.equal(JSON.stringify(item),before);assert.equal(JSON.stringify(context),ctx);assert.equal(old.expiresOn,'2026-10-06');
 assert.equal(warrantyDateLabel('2026-02-28'),'28/02/2026');assert.equal(warrantyDateLabel('2026-02-30'),'Fecha inválida');
});
