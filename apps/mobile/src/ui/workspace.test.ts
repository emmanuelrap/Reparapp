import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { detailSections } from './workspace-model';
import { focusDialog } from './dialog-focus';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
test('detail sections cover the existing workflow with stable identities', () => {
  assert.deepEqual(detailSections.map(section => section.key), ['work', 'payments', 'media', 'warranty', 'record']);
  assert.equal(new Set(detailSections.map(section => section.key)).size, 5);
  for (const section of detailSections) assert.ok(section.icon && section.label);
});
test('switching detail sections hides views without unmounting capture owners', () => {
  const text = source('./workspace.tsx');
  assert.match(text, /detailSections\.map\(section => <View key=\{section.key\}/);
  assert.match(text, /display: 'none'/);
  assert.match(text, /accessibilityElementsHidden=\{active !== section.key\}/);
  assert.match(text, /\{children\[section.key\]\}/);
});
test('money overview reuses a checked payment read and rejects other jobs or versions', () => {
  const root = source('./WorkshopApp.tsx');
  assert.match(root, /paymentSummary\?\.job_id === detail.job.id/);
  assert.match(root, /paymentSummary.job_version === detail.job.version/);
  assert.match(root, /paymentSummary.status === detail.job.status/);
  assert.match(root, /onSummary=\{setPaymentSummary\}/);
  const panel = source('./PaymentsPanel.tsx');
  assert.match(panel, /resource.loading\|\|resource.error\?null:resource.data\?\?null/);
  assert.doesNotMatch(source('./workspace.tsx'), /reader\.payments|fetch\(/);
});
test('closed or empty editors can collapse but drafts and errors remain visible', () => {
  for (const file of ['./ServiceEditor.tsx', './MaterialEditor.tsx']) {
    assert.match(source(file), /ready&&!draft&&!restoreError&&!error&&!notice&&conflictCopy\?\.scope!==copyScope&&\(closed\|\|!items.some/);
  }
});
test('warranties reuse the items read with job and version guards, preserving other consumers', () => {
  const root = source('./WorkshopApp.tsx'), panel = source('./JobItemsPanel.tsx');
  assert.match(root, /warrantyItems\?\.jobId === detail.job.id/);
  assert.match(root, /warrantyItems.jobVersion === detail.job.version/);
  assert.match(root, /onWarrantyItems=\{setWarrantyItems\}/);
  assert.match(panel, /timezone&&!onWarrantyItems/);
  assert.match(panel, /return \{ items, templates, jobId: scope.jobId, jobVersion \}/);
});
test('business menu cannot navigate during its dismissal animation', () => {
  assert.match(source('./WorkshopApp.tsx'), /if \(!open\) return; setOpen\(false\); action\(\)/);
});
test('catalog lists share surface and heading patterns without changing their forms', () => {
  for (const file of ['./ServiceCatalogScreen.tsx', './SupplyCatalogScreen.tsx']) {
    assert.match(source(file), /renderItem=\{\(\{item\}\)=>\<Section title=\{item.name\}/);
    assert.match(source(file), /ListHeaderComponent=\{<View style=\{styles.gap\}>\s*<WorkMasthead label="CATÁLOGOS"><SectionHeading prominent/);
    assert.match(source(file), /if\(draft\)return <Page>/);
  }
});
test('shared dialogs wrap actions and only the top dialog handles keyboard input', () => {
  assert.match(source('./AppDialog.tsx'), /flexWrap: 'wrap', rowGap: spacing.sm/);
  assert.match(source('./dialog-focus.ts'), /if \(stack.at\(-1\) !== surface\) return/);
  assert.match(source('./dialog-focus.ts'), /stack.splice\(index, 1\)/);
  assert.match(source('./components.tsx'), /if \(!loading && !error && !empty\) return null/);
  assert.doesNotMatch(source('./WorkshopApp.tsx'), /> {2,}(?=<|\{)/);
});
test('web dialog focus enters a neutral heading, traps Tab and returns to its trigger', () => {
  const listeners = new Map<string, (event: KeyboardEvent) => void>();
  const doc = { activeElement: null as unknown, addEventListener: (key: string, fn: (event: KeyboardEvent) => void) => listeners.set(key, fn), removeEventListener: (key: string) => listeners.delete(key) };
  const node = () => {
    const attributes = new Map<string, string>();
    return { attributes, isConnected: true, textContent: 'Confirmar', tabIndex: 0, ownerDocument: doc,
      getAttribute: (key: string) => attributes.get(key) ?? null, setAttribute: (key: string, value: string) => attributes.set(key, value),
      removeAttribute: (key: string) => attributes.delete(key), getClientRects: () => [{}], matches: () => false,
      focus() { doc.activeElement = this; } };
  };
  const heading = node(), first = node(), last = node(), trigger = node();
  const surface = { ...node(), querySelector: () => heading, querySelectorAll: () => [first, last], contains: (value: unknown) => [heading, first, last].includes(value as typeof first) };
  let dismissed = 0;
  const cleanup = focusDialog(surface as unknown as HTMLElement, trigger as unknown as HTMLElement, () => dismissed++);
  assert.equal(doc.activeElement, heading);
  assert.equal(surface.attributes.get('role'), 'dialog');
  const key = (value: string, shiftKey = false) => { let prevented = false; listeners.get('keydown')!({ key: value, shiftKey, preventDefault: () => { prevented = true; }, stopPropagation() {} } as KeyboardEvent); return prevented; };
  last.focus(); assert.equal(key('Tab'), true); assert.equal(doc.activeElement, first);
  assert.equal(key('Tab', true), true); assert.equal(doc.activeElement, last);
  assert.equal(key('Escape'), true); assert.equal(dismissed, 1);
  cleanup(); assert.equal(doc.activeElement, trigger); assert.equal(listeners.size, 0);
});
