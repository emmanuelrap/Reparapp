import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const presentation = source('./home-jobs-presentation.tsx');
const root = source('./WorkshopApp.tsx');
const home = root.slice(root.indexOf('function RealHomeScreen'), root.indexOf('function RealJobsScreen'));
const jobs = root.slice(root.indexOf('function RealJobsList'), root.indexOf('function RealDetailScreen'));

// Structural guards complement, but cannot replace, real layout/keyboard checks.
test('private records retain complete identity, reason, dates, priority and supplied read-only content', () => {
  for (const value of ['vehicle.description', 'customer.name', 'job.intake_reason', 'job.planned_delivery_date', 'job.created_at', 'shortId(job.id)', '{financial}', '{cover}']) {
    assert.ok(presentation.includes(value), value);
  }
  assert.match(presentation, /priorityLabels\(job, priorityDay\)/);
  assert.match(presentation, /<JobStatusBadge status=\{job.status\}/);
  assert.doesNotMatch(presentation, /numberOfLines|maxFontSizeMultiplier|allowFontScaling=\{false\}/);
  assert.doesNotMatch(presentation, /fetch\(|\.rpc\(|useRemoteResource|useJobFinancialBatch|navigation\./);
});

test('open identity has one named touch target and photo retry is not nested inside it', () => {
  assert.match(presentation, /<TouchableRipple onPress=\{onOpen\} accessibilityRole="button"/);
  assert.match(presentation, /accessibilityLabel=\{'Abrir trabajo de ' \+ vehicle.description \+ ', cliente ' \+ customer.name\}/);
  const record = presentation.slice(presentation.indexOf('export function JobListRecord'));
  assert.ok(record.indexOf('</TouchableRipple>') < record.indexOf('{cover}'));
  assert.match(presentation, /openRecord: \{ minHeight: layout.touchTarget \}/);
  assert.doesNotMatch(presentation, /Card|ActionButton/);
});

test('compact metrics reuse domain statuses/counts, named targets and existing theme', () => {
  assert.match(presentation, /activeHomeStatuses.map\(status/);
  assert.match(presentation, /onPress=\{\(\) => onSelect\(status\)\}/);
  assert.match(presentation, /\$\{statusLabels\[status\]\}: \$\{counts\[status\]\}. Ver trabajos/);
  assert.match(presentation, /metric: \{ flexGrow: 1, minHeight: layout.touchTarget,/);
  assert.match(presentation, /width < 768 \? '46%' : '22%'/);
  assert.doesNotMatch(presentation, /#[0-9a-fA-F]{3,8}\b|fontSize:|Animated|Reanimated/);
});

test('only real Home/Jobs consume private records without removing controls or changing refresh/page guards', () => {
  assert.equal((root.match(/<JobListRecord /g) ?? []).length, 2);
  assert.ok(home.includes('<JobListRecord ') && jobs.includes('<JobListRecord '));
  assert.match(home, /<HomeStatusSummary counts=\{data.counts\} onSelect=\{status => navigation.navigate\('Jobs', \{ status \}\)\}/);
  const order = ['title="Por atender"', 'ListEmptyComponent=', 'title="Estado de los trabajos"', 'title="Avisos y recordatorios"'].map(marker => home.indexOf(marker));
  assert.ok(order.every((position, index) => position >= 0 && (index === 0 || position > order[index - 1])));
  for (const text of [home, jobs]) {
    assert.match(text, /refreshing=\{resource.loading\} onRefresh=\{refresh\}/);
    assert.match(text, /disabled=\{resource.loading \|\| !!resource.error\}/);
    assert.match(text, /values => values.at\(-1\) === cursor/);
    assert.match(text, /refreshFocus.capture\(\);refresh\(\)/);
    assert.match(text, /navigation.navigate\('Detail', \{ jobId: item.job.id \}\)/);
  }
  assert.match(jobs, /onIconPress=\{applySearch\} onSubmitEditing=\{applySearch\} onClearIconPress=\{clearSearch\}/);
  assert.match(jobs, /buttonRef=\{allFilter\}/);
  // The header back button returns to Home; phones refresh by pulling the list.
  assert.doesNotMatch(jobs, /Volver a Inicio/);
  assert.match(jobs, /Platform.OS==='web'\?<View style=\{homeJobsVisual.filterHeading\}>/);
  assert.match(jobs, /financial=\{<JobFinancialLabel summary=\{finances.summary\(item.job.id\)\}/);
  for (const label of ['Nuevo trabajo', 'Buscar trabajos', 'Actualizar trabajos', 'Limpiar búsqueda', 'Ver todos los estados', 'Siguientes trabajos']) assert.ok(jobs.includes(label));
  assert.match(home, /resource.loading && !data/);
  assert.match(home, /!resource.loading && !resource.error && data/);
  assert.match(jobs, /!resource.loading && !resource.error/);
});
