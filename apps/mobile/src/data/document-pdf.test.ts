import test from 'node:test';import assert from 'node:assert/strict';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {documentPdf,validatePdf,wrapPdfLines} from './document-pdf';
import {readJobDocument} from './job-documents';
import type {WorkshopReader} from './workshop-read';
import {detail,item,payments,id,actor} from '../test-fixtures/customer-message';
const scope={actorId:actor,businessId:id,jobId:id};
const reader=(d=detail)=>({detail:async()=>d,jobItems:async()=>[item],payments:async()=>({...payments,status:d.job.status}),followup:async()=>({job_id:id,job_version:1,status:d.job.status,delivered_on:d.job.status==='delivered'?'2026-10-07':null})}) as unknown as WorkshopReader;
test('PDF wrapping keeps ordinary words whole and bounds long headings and identifiers',async()=>{
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
 const words='Revisión de alimentación eléctrica y conectores de pantalla';
 const lines=wrapPdfLines(words,font,10,150);
 assert.deepEqual(lines.flatMap(line=>line.split(' ')),words.split(' '));
 assert.ok(lines.every(line=>font.widthOfTextAtSize(line,10)<=150));
 const identifier='A'.repeat(180),parts=wrapPdfLines(identifier,font,10,150);
 assert.equal(parts.join(''),identifier);assert.ok(parts.every(line=>font.widthOfTextAtSize(line,10)<=150));
 const bold=await doc.embedFont(StandardFonts.HelveticaBold),title=('Constancia de recepción y revisión de equipos ').repeat(5).slice(0,200);
 const headings=wrapPdfLines(title,bold,14,507.28);
 assert.ok(headings.length>1);assert.ok(headings.every(line=>bold.widthOfTextAtSize(line,14)<=507.28));
 assert.equal(headings.join(' ').trim(),title.trim());assert.deepEqual(wrapPdfLines('',font,10,150),['']);
});
test('real PDF bytes reopen, Spanish accents remain supported and long content paginates',async()=>{
 const file=await documentPdf({kind:'recepcion',title:'Constancia de recepción',text:('Revisión de vehículo, radiador y garantía. '.repeat(20)+'\n').repeat(100)});
 validatePdf(scope,file);assert.equal(file.name,'recepcion.pdf');const reopened=await PDFDocument.load(file.bytes);assert.ok(reopened.getPageCount()>2);assert.equal(reopened.getTitle(),'Constancia de recepción');
});
test('unsupported glyphs, malformed documents/files and cross-scope never silently succeed',async()=>{
 await assert.rejects(documentPdf({kind:'entrega',title:'Entrega',text:'Nombre 😀'}),{code:'PDF_TEXT_UNSUPPORTED'});
 await assert.rejects(documentPdf({kind:'entrega',title:'Entrega',text:''}));
 const file=await documentPdf({kind:'entrega',title:'Entrega',text:'Prueba'});assert.throws(()=>validatePdf({...scope,actorId:'bad'},file));assert.throws(()=>validatePdf(scope,{...file,name:'archivo.exe' as typeof file.name}));assert.throws(()=>validatePdf(scope,{...file,bytes:new Uint8Array([1,2,3])}));
});
test('receipt whitelists reported reason and identity without private fields or unrelated costs',async()=>{
 const result=await readJobDocument(reader(),undefined,scope,'Negocio','recepcion',new AbortController().signal);
 assert.match(result.text,/INTERNAL_INTAKE/);assert.doesNotMatch(result.text,/INTERNAL_JOB|INTERNAL_DIAGNOSIS|INTERNAL_CUSTOMER|INTERNAL_ADDRESS|INTERNAL_CAR|98765/);assert.match(result.text,/No es firma/);
});
test('delivery requires actual delivered state and exposes only public summary/terms',async()=>{
 await assert.rejects(readJobDocument(reader(),undefined,scope,'Negocio','entrega',new AbortController().signal),{code:'DELIVERY_REQUIRED'});
 const r=await readJobDocument(reader({...detail,job:{...detail.job,status:'delivered'}}),undefined,scope,'Negocio','entrega',new AbortController().signal);
 assert.match(r.text,/Entrega registrada: 2026-10-07/);assert.doesNotMatch(r.text,/INTERNAL_JOB|INTERNAL_DIAGNOSIS|98765/);
});
