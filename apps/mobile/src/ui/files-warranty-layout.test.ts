import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {validatePrepared,MediaError,type PreparedMedia} from '../domain/job-media';

const source=(file:string)=>readFileSync(new URL(file,import.meta.url),'utf8');

test('warranty copy names the business and work without changing date computation',()=>{
 const text=source('./WarrantyPanel.tsx');
 assert.ok(text.includes('Fecha del negocio:'));
 assert.ok(text.includes('El servicio sigue solicitado. Entregar el trabajo no lo marca realizado.'));
 assert.ok(!text.includes('fecha del taller'));
 assert.match(text,/warrantyDates\(item,\{today,deliveredOn,deliveryReady\}\)/);
 assert.match(text,/workshopDay\(now,timezone\)/);
});
test('original video must already satisfy the selected resolution without resizing',()=>{
 const video:PreparedMedia={uri:'local',kind:'video',bytes:1024,width:1920,height:1080,durationMs:1000,mime:'video/mp4',quality:'1080',sha256:'a'.repeat(64)};
 assert.doesNotThrow(()=>validatePrepared(video));
 assert.throws(()=>validatePrepared({...video,quality:'720'}),e=>e instanceof MediaError&&e.code==='LIMIT');
 assert.doesNotThrow(()=>validatePrepared({...video,width:1280,height:720,quality:'720'}));
 assert.doesNotThrow(()=>validatePrepared({...video,width:720,height:1280,quality:'720'}));
});
test('media presentation distinguishes web original validation from native compression',()=>{
 const text=source('./JobMediaPanel.tsx');
 assert.match(text,/Platform.OS==='web'\?'Resolución máxima del original':'Preparación del video'/);
 assert.match(text,/Original hasta \$\{quality\}p/);
 assert.match(text,/Video original validado/);
 assert.match(text,/no se reduce el video/);
 assert.match(source('../data/media-runtime.web.ts'),/source.kind === 'photo' \? await photo\(original\) : original/);
});
test('media discard stays secondary and pending reservations remain protected',()=>{
 const text=source('./JobMediaPanel.tsx');
 assert.match(text,/!draft.pending\?<Accordion title="Opciones de el borrador"/);
 assert.match(text,/if\(copyActive\|\|locked.current\|\|!d\|\|d.pending\)return/);
 assert.match(text,/>Conservar borrador<\/ActionButton>/);
 assert.match(text,/>Descartar borrador<\/ActionButton>/);
 assert.match(text,/visible=\{confirmDiscard\} dismissable=\{!busy\}/);
});
test('local media preview precedes classification and the upload decision',()=>{
 const text=source('./JobMediaPanel.tsx');
 const preview=text.indexOf('preview&&!preview.remote?');
 assert.ok(preview>0);
 assert.ok(preview<text.indexOf('Tipo de archivo'));
 assert.ok(preview<text.indexOf('<OptionalNote'));
 assert.ok(preview<text.indexOf("draft.pending?'Reintentar la misma carga':'Guardar en el trabajo'"));
 assert.match(text,/preview\?\.remote\?<><MediaPreview/);
});
test('local media discard identifies its kind and selected category without changing cleanup',()=>{
 const text=source('./JobMediaPanel.tsx');
 assert.match(text,/<Text variant="titleSmall">\{draft.source.kind==='photo'\?'Foto':'Video'\} · \{mediaCategories\[draft.category\]\}<\/Text>/);
 assert.match(text,/onPress=\{\(\)=>void discard\(\)\}>Descartar borrador/);
 assert.match(text,/await editorDrafts.clear\(scope,d\)/);
 assert.match(text,/await runtime.cleanup\(scope,d\)/);
});
test('warranty empty states distinguish no concepts from an empty filter',()=>{
 const text=source('./WarrantyPanel.tsx');
 assert.match(text,/!items.length\?<Text>Aún no hay servicios ni insumos/);
 assert.match(text,/Ver todas las garantías/);
 assert.match(text,/setKind\('all'\);setPage\(0\)/);
 assert.match(text,/warrantyDates\(item,\{today,deliveredOn,deliveryReady\}\)/);
});


test('intervention links name their destination without decorative icon glyphs',()=>{
 const text=source('./ClaimInterventionsPanel.tsx');
 assert.match(text,/icon="open-in-new" accessibilityLabel=/);
 assert.match(text,/accessibilityLabel=\{`\$\{link.source_job_id===scope.jobId\?'Abrir intervención':'Abrir trabajo original'\}/);
 assert.match(text,/onOpen\(link.source_job_id===scope.jobId\?link.job_id:link.source_job_id\)/);
});


test('stable document actions precede asynchronous attachment content',()=>{
 const text=source('./WorkshopApp.tsx');
 const media=text.slice(text.indexOf('        media: <>'),text.indexOf('        warranty: <>'));
 assert.ok(media.indexOf('Documentos para el cliente')>=0);
 assert.ok(media.indexOf('Documentos para el cliente')<media.indexOf('<JobMediaPanel'));
 assert.ok(media.indexOf('kind="entrega"')<media.indexOf('<JobMediaPanel'));
 assert.ok(media.indexOf('<JobMediaPanel')<media.indexOf('<CustomerTrackingPanel'));
 assert.equal((media.match(/<JobMediaPanel /g)??[]).length,1);
 assert.match(media,/service=\{mediaService\} runtime=\{mediaRuntime\}/);
});
