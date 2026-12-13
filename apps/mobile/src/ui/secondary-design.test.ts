import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// Composition guards complement the existing domain/journal tests and browser QA.
test('read-only state labels wrap without introducing click targets or new color literals', () => {
  const text = source('./secondary-feedback.tsx');
  assert.match(text, /maxWidth: '100%'/);
  assert.match(text, /flexShrink: 1/);
  assert.doesNotMatch(text, /onPress|#[a-fA-F0-9]{6}|numberOfLines|allowFontScaling/);
});

test('message composition separates review, preview and explicit preparation without changing dispatch', () => {
  const text = source('./CustomerMessageScreen.tsx');
  for (const title of ['Destinatario y mensaje', 'Vista previa', 'Preparar para compartir']) assert.ok(text.includes(title));
  assert.match(text, /<FieldInput label="Teléfono del destinatario"/);
  assert.match(text, /message=\{field==='text'/);
  assert.match(text, /await drafts.write\(scope,draft\);return dispatch.prepare/);
  assert.match(text, /const previewText=frozen&&journal\?journal.request.content_text:text/);
  assert.match(text, /dispatch.resolveWithoutOpening\(\)/);
});

test('history and media records keep full metadata and individual explicit actions', () => {
  const history = source('./MessageHistoryPanel.tsx'), media = source('./JobMediaPanel.tsx');
  assert.match(history, /<RecordRow key=\{e.id\}/);
  assert.match(history, /expanded:selected===e.id/);
  assert.doesNotMatch(history, /<List.Item/);
  assert.match(media, /<RecordRow key=\{entry.id\}/);
  assert.match(media, /entry.state==='ready'\?<ActionButton/);
  assert.match(media, /await persist\(frozen\);const bytes/);
  assert.match(media, /service.url\(scope,entry\)/);
});

test('warranty labels remain calculated by the domain and never imply approved coverage', () => {
  const text = source('./WarrantyPanel.tsx');
  assert.match(text, /dates:warrantyDates\(item,/);
  assert.match(text, /label=\{warrantyStatusLabels\[dates.status\]\}/);
  assert.match(text, /El plazo no decide si una reclamación está cubierta/);
  assert.match(text, /<RecordRow key=\{item.id\}/);
});

test('secondary warranty owners initialize lazily and stay mounted when hidden', () => {
  for (const name of ['./WarrantyClaimsPanel.tsx', './ClaimInterventionsPanel.tsx', './MaterialReplacementsPanel.tsx']) {
    const text = source(name);
    assert.match(text, /visited\?<View/);
    assert.match(text, /display:'none'/);
    assert.match(text, /accessibilityElementsHidden=\{!open\}/);
    assert.match(text, /expanded:open/);
    assert.doesNotMatch(text, /open\?<(Claims|Interventions|ReplacementEditor)/);
  }
});

test('claim feedback names the selected concept and retains owner-only confirmed resolution', () => {
  const text = source('./WarrantyClaimsPanel.tsx');
  assert.match(text, /code==='VALIDATION_ERROR'&&\['problem','resolution','item_id'\]/);
  assert.match(text, /if\(!itemId\)\{setField\('item_id'\)/);
  assert.match(text, /message=\{field==='resolution'\?error:undefined\}/);
  assert.match(text, /includes\(c.status\)&&owner/);
  assert.match(text, /visible=\{!!decision\}/);
});

test('PDF presentation retains version identity, revalidation and explicit result wording', () => {
  const text = source('./JobDocumentButton.tsx');
  assert.match(text, /readJobDocument\(reader,service,scope,workshop,kind,abort.signal,estimateId\)/);
  assert.match(text, /reader.access\(scope.actorId,abort.signal\)/);
  assert.match(text, /Descarga de PDF solicitada/);
  assert.match(text, /<RecordRow title=/);
});

test('replacement presentation does not interpret unspecified months as a zero warranty', () => {
  const text = source('./MaterialReplacementsPanel.tsx');
  assert.match(text, /replacement.months===null\?'Sin especificar'/);
  assert.doesNotMatch(text, /replacement.months\?\?0/);
});
