import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const root = source('./WorkshopApp.tsx');
const detail = root.slice(root.indexOf('function RealDetailScreen'), root.indexOf('function useSearchDelay'));
const identity = source('./detail-presentation.tsx');
const workspace = source('./workspace.tsx');

// Source guards do not establish viewport, keyboard or native behavior.
test('detail identity keeps full equipment/customer, folio, state and business-zone receipt date', () => {
  for (const value of ['{equipment}', '{customer}', 'shortId(jobId)', '<JobStatusBadge status={status}', 'workshopDate(receivedAt, timezone)']) assert.ok(identity.includes(value), value);
  assert.match(identity, /accessibilityRole="header"/);
  assert.match(identity, /entity: \{ flex: 1, flexBasis: 160, minWidth: 0/);
  assert.doesNotMatch(identity, /numberOfLines|allowFontScaling|maxFontSizeMultiplier|fetch\(|useState|onPress|Animated|fontSize:|#[0-9a-fA-F]{3,8}\b/);
});
test('detail entry waits for its heading and never steals another active control',()=>{
 assert.match(identity,/nativeID=\{headingId\}/);
 assert.match(detail,/detailRouteActive\.current=false;detailFocusPending\.current=false/);
 assert.match(detail,/if\(!detail\|\|!detailRouteActive\.current\|\|!detailFocusPending\.current\)return/);
 assert.match(detail,/document\.activeElement===document\.body\)document\.getElementById\(detailHeadingId\)\?\.focus\(\)/);
});

test('detail keeps summary guards, always-visible followup and exact capture identities across five mounted sections', () => {
  assert.match(detail, /paymentSummary\?\.job_id === detail.job.id && paymentSummary.job_version === detail.job.version/);
  assert.match(detail, /paymentSummary.status === detail.job.status/);
  assert.match(detail, /<MoneyOverview summary=\{currentSummary\}/);
  assert.ok(detail.indexOf('<FollowupPanel ') < detail.indexOf('<DetailWorkspace>'));
  for (const section of ['work', 'payments', 'media', 'warranty', 'record']) assert.ok(detail.includes(`${section}: <>`));
  assert.match(detail, /onState=\{setFollowup\}/);
  assert.match(detail, /onSummary=\{setPaymentSummary\}/);
  assert.match(detail, /onWarrantyItems=\{setWarrantyItems\}/);
  assert.match(workspace, /detailSections.map\(section => <View key=\{section.key\}/);
  assert.match(workspace, /active !== section.key && \{ display: 'none' \}/);
  assert.match(workspace, /accessibilityElementsHidden=\{active !== section.key\}/);
  assert.match(workspace, /importantForAccessibility=\{active === section.key \? 'auto' : 'no-hide-descendants'\}/);
  assert.match(workspace, /\{children\[section.key\]\}/);
});

test('money distinguishes unavailable, empty, singular/plural unpriced, known balance and credit without new calculations', () => {
  assert.match(workspace, /summary \? paymentBalance\(summary\) : null/);
  assert.match(workspace, /summary.item_count===0 \? 'Sin conceptos registrados\.'/);
  assert.match(workspace, /summary.unpriced_count===1 \? '1 concepto sin precio\.' : `\$\{summary.unpriced_count\} conceptos sin precio\.`/);
  assert.match(workspace, /Consulta Cobros para ver el saldo\./);
  assert.match(workspace, /amount < 0 \? 'Saldo a favor' : 'Saldo pendiente'/);
  assert.match(workspace, /money\(Math.abs\(amount\)\)/);
  for (const value of ['summary.total_registered_cents', 'summary.paid_cents']) assert.ok(workspace.includes(value));
  assert.match(workspace, /indeterminate\?'bodySmall':'headlineSmall'/);
});

test('communication remains visible with original navigation and complete accessible outcome names', () => {
  assert.match(detail, /accessibilityLabel=\{detail.job.status==='completed'\?'Revisar aviso de terminación':'Mensaje al cliente'\}/);
  assert.match(detail, /onPress=\{\(\)=>navigation.navigate\('Message',\{jobId:detail.job.id\}\)\}/);
  assert.match(detail, /attention\?<ActionButton icon="bell-plus-outline" onPress=\{\(\)=>navigation.navigate\('Inbox',\{jobId:detail.job.id\}\)\}/);
  assert.ok(detail.indexOf('>Agregar recordatorio</ActionButton>') < detail.indexOf('<DetailWorkspace>'));
  assert.match(detail, /<DataState loading=\{resource.loading\} error=\{resource.error\} onRetry=\{resource.retry\}/);
});
