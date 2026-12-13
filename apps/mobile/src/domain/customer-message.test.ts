import assert from 'node:assert/strict';
import {test} from 'node:test';
import {customerSummary,templateMessage,whatsappPhone,whatsappUrl} from './customer-message';
import {id,actor,detail,item,payments} from '../test-fixtures/customer-message';
test('WhatsApp phone is explicit Mexico or international and rejects arbitrary input',()=>{
 assert.equal(whatsappPhone('(311) 123-4567'),'523111234567');assert.equal(whatsappPhone('+1 415 123 4567'),'14151234567');assert.equal(whatsappPhone('523111234567'),'523111234567');
 for(const value of ['123','abc3111234567','3111234567?x=1','+0523111234567','123+4567890','++123456789','0034112345678'])assert.throws(()=>whatsappPhone(value));
 const text='Hola & mañana? #sí\nOtro';assert.equal(new URL(whatsappUrl('3111234567',text)).searchParams.get('text'),text);
 assert.throws(()=>whatsappUrl('3111234567',' '));assert.throws(()=>whatsappUrl('3111234567','a'.repeat(16001)));
});
test('summary strictly whitelists public fields, never notes, cost, address, diagnosis or links',()=>{
 const value=customerSummary('Taller',detail,[item],payments);
 assert.match(value,/Radiador/);assert.match(value,/Pendiente de realizar/);assert.match(value,/1,000/);assert.doesNotMatch(value,/INTERNAL|98765|00000000|https:/);
 assert.match(value,/No es factura/);assert.match(templateMessage('completed','Cliente','Auto','Taller'),/coordinar la entrega/);
});
test('missing prices never declare zero due, paid or completed',()=>{
 const s=customerSummary('Taller',detail,[{...item,unit_price_cents:null}],{...payments,total_registered_cents:0,unpriced_count:1});
 assert.match(s,/Precio pendiente/);assert.match(s,/Saldo sin determinar/);assert.doesNotMatch(s,/Saldo pendiente:.*0\.00/);
 const credit=customerSummary('Taller',detail,[item],{...payments,paid_cents:200000});assert.match(credit,/Saldo a favor/);
});
test('summary rejects mixed versions, foreign items, counts, total and pending count',()=>{
 for(const p of [{...payments,job_version:2},{...payments,business_id:actor},{...payments,total_registered_cents:1},{...payments,item_count:2},{...payments,unpriced_count:1}])assert.throws(()=>customerSummary('Taller',detail,[item],p));
 assert.throws(()=>customerSummary('Taller',detail,[{...item,job_id:actor}],payments));
});
test('public warranties use labor delivery and piece purchase dates, never infer eligibility',()=>{
 const performed={...item,kind:'service' as const,service_status:'performed' as const,name:'Cambio de aceite',warranty_coverage:'Mano de obra',warranty_exclusions:'Mal uso',purchase_cost_cents:null};
 const delivered={...detail,job:{...detail.job,status:'delivered' as const}};
 const terms={job_id:id,job_version:1,delivered_on:'2026-10-06'};
 const labor=customerSummary('Taller',delivered,[performed],payments,terms);
 assert.match(labor,/Inicio: 2026-10-06/);assert.match(labor,/Fin del plazo: 2027-01-06/);assert.match(labor,/Exclusiones: Mal uso/);assert.doesNotMatch(labor,/INTERNAL|98765|https:/);assert.match(labor,/no confirma/);
 const piece={...item,material_status:'used' as const,purchased_on:'2026-01-31',store_name:'Refaccionaria',warranty_months:1,warranty_coverage:'Defecto de fabricación',warranty_exclusions:'Mal uso'};
 const p=customerSummary('Taller',detail,[piece],payments,{...terms,delivered_on:null});assert.match(p,/Inicio: 2026-01-31/);assert.match(p,/Fin del plazo: 2026-02-28/);assert.match(p,/Tienda: Refaccionaria/);assert.doesNotMatch(p,/98765|INTERNAL/);
 const awaiting=customerSummary('Taller',detail,[performed],payments,{...terms,delivered_on:null});assert.match(awaiting,/Inicio pendiente: entrega efectiva/);assert.doesNotMatch(awaiting,/Fin del plazo/);
 assert.throws(()=>customerSummary('Taller',detail,[piece],payments,{...terms,job_version:2}));
});
