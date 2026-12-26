import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { focusDialog } from './dialog-focus';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
test('message template decisions identify the work and selected template without changing apply',()=>{
 const message=source('./CustomerMessageScreen.tsx'),history=source('./MessageHistoryPanel.tsx');
 assert.match(message,/subtitle=\{info.data\?info.data.vehicle.description\+' · '\+info.data.customer.name:/);
 assert.match(message,/<Text variant="titleSmall">\{info.data.vehicle.description\+' · '\+info.data.customer.name\}<\/Text>/);
 assert.match(message,/<Text>Plantilla: \{messageTemplates\[confirm\]\}<\/Text>/);
 assert.match(message,/onPress=\{\(\)=>confirm&&apply\(confirm\)\}>Reemplazar mensaje/);
 assert.match(history,/<Accordion title="Historial de comunicaciones">\s*<View style=\{styles.gap\}>/);
 assert.match(history,/service.detail\(scope,selected,signal\)/);
});
test('item editor decisions identify the existing concept and material actions name their effects', () => {
  for(const file of ['ServiceEditor','MaterialEditor']) {
    assert.match(source(`./${file}.tsx`), /<Text variant="titleSmall">\{currentItem\?\.name\?\?draft.fields.name\}<\/Text>/);
  }
  const material=source('./MaterialEditor.tsx');
  assert.match(material, /dialog==='reload'\?'Usar datos actuales':'Descartar edición'/);
  assert.match(material, /<Accordion title="Compra y detalles \(opcional\)"[^\r\n]*>\s*<View style=\{styles.gap\}>/);
  assert.match(material, /<Accordion title="Garantía de la tienda"[^\r\n]*>\s*<View style=\{styles.gap\}>/);
});
test('followup decisions show the complete equipment and customer context from the current detail', () => {
  assert.match(source('./WorkshopApp.tsx'), /jobLabel=\{detail.vehicle.description \+ ' · ' \+ detail.customer.name\}/);
  assert.match(source('./FollowupPanel.tsx'), /jobLabel:string/);
  assert.match(source('./FollowupPanel.tsx'), /<Dialog.Content><Text variant="titleSmall">\{jobLabel\}<\/Text><Text>/);
  assert.doesNotMatch(source('./FollowupPanel.tsx'), /jobLabel\.slice|jobLabel\.substring/);
});
test('closed shared dialogs unmount after their hooks, without retaining decision callbacks', () => {
  const text = source('./AppDialog.tsx');
  const hidden = text.indexOf('if (!props.visible) return null;');
  assert.ok(hidden > text.indexOf('}, [id, props.visible, focusReturnId]);'));
  assert.ok(hidden < text.indexOf('return <PaperDialog'));
  assert.match(text, /return \(\) => \{ observer.disconnect\(\); cleanup\?\.\(\); \}/);
  assert.match(text, /dismissableBackButton \?\? props.dismissable \?\? true/);
  assert.match(text, /setAttribute\('aria-label', 'Cerrar diálogo'\)/);
});
test('confirmations name their effects without changing the existing request callbacks', () => {
  const team = source('./TeamScreen.tsx');
  assert.match(team, /confirm&&void save\(confirm\)/);
  assert.match(team, /release\?'Cerrar guardado pendiente':confirm\?\.action==='deactivate'\?'Retirar acceso':'Revocar invitación'/);
  assert.match(source('./PaymentsPanel.tsx'), /dialog==='discard'\?'Descartar borrador':draft\?\.action==='void'\?'Anular registro':'Registrar pago'/);
  assert.match(source('./FollowupPanel.tsx'), /dialog==='confirm'\?selectedAction\?\.label\?\?'Guardar cambio':dialog==='reload'\?'Usar datos actuales':'Descartar borrador'/);
  assert.match(source('./FollowupPanel.tsx'), /editorDrafts.discardIfUnchanged\(scope,current.current!\)/);
  assert.match(source('./FollowupPanel.tsx'), /Borrador descartada\. El estado y la fecha registrados no cambiaron\./);
  assert.match(source('./ServiceEditor.tsx'), /dialog==='perform'\?'Marcar realizado':dialog==='reload'\?'Usar datos actuales':'Descartar edición'/);
  for (const file of ['PaymentsPanel', 'FollowupPanel', 'ServiceEditor']) {
    assert.match(source(`./${file}.tsx`), /current.current\?\.pending/);
    assert.match(source(`./${file}.tsx`), /dismissable=\{!busy\}/);
  }
});

// Focus behavior tests with DOM-shaped nodes; web UI checks complement these, not native E2E.
function context() {
  const listeners = new Set<(event: KeyboardEvent) => void>();
  const doc = { activeElement: null as unknown,
    addEventListener: (_key: string, fn: (event: KeyboardEvent) => void) => listeners.add(fn),
    removeEventListener: (_key: string, fn: (event: KeyboardEvent) => void) => listeners.delete(fn) };
  const node = () => {
    const attributes = new Map<string, string>();
    return { attributes, ownerDocument: doc, isConnected: true, textContent: 'Decisión', tabIndex: 0,
      getAttribute: (key: string) => attributes.get(key) ?? null,
      setAttribute: (key: string, value: string) => attributes.set(key, value),
      removeAttribute: (key: string) => attributes.delete(key),
      getClientRects: () => [{}], matches: () => false,
      focus() { doc.activeElement = this; } };
  };
  const surface = () => {
    const heading = node(), first = node(), last = node();
    return { ...node(), heading, first, last, querySelector: () => heading,
      querySelectorAll: () => [first, last],
      contains: (value: unknown) => [heading, first, last].includes(value as typeof first) };
  };
  const key = (value: string) => {
    let prevented = 0;
    const event = { key: value, shiftKey: false, preventDefault: () => { prevented++; }, stopPropagation() {} } as KeyboardEvent;
    for (const listener of listeners) listener(event);
    return prevented;
  };
  return { doc, node, surface, key, listeners };
}
test('closing an underlying dialog leaves focus and keyboard ownership with the top dialog', () => {
  const c = context(), trigger = c.node(), lower = c.surface(), upper = c.surface();
  const lowerCleanup = focusDialog(lower as unknown as HTMLElement, trigger as unknown as HTMLElement);
  let dismissals = 0;
  const upperCleanup = focusDialog(upper as unknown as HTMLElement, lower.first as unknown as HTMLElement, () => dismissals++);
  lowerCleanup();
  assert.equal(c.doc.activeElement, upper.heading);
  upper.last.focus(); assert.equal(c.key('Tab'), 1); assert.equal(c.doc.activeElement, upper.first);
  assert.equal(c.key('Escape'), 1); assert.equal(dismissals, 1);
  upperCleanup(); assert.equal(c.listeners.size, 0);
});
test('closing a top dialog returns to the underlying trigger, then closing the parent returns to the page', () => {
  const c = context(), trigger = c.node(), lower = c.surface(), upper = c.surface();
  const lowerCleanup = focusDialog(lower as unknown as HTMLElement, trigger as unknown as HTMLElement);
  const upperCleanup = focusDialog(upper as unknown as HTMLElement, lower.first as unknown as HTMLElement);
  upperCleanup(); assert.equal(c.doc.activeElement, lower.first);
  lower.last.focus(); assert.equal(c.key('Tab'), 1); assert.equal(c.doc.activeElement, lower.first);
  lowerCleanup(); assert.equal(c.doc.activeElement, trigger); assert.equal(c.listeners.size, 0);
});
test('closing a dialog does not replace focus already moved to a result or another control',()=>{
 const c=context(),trigger=c.node(),dialog=c.surface(),result=c.node();
 const cleanup=focusDialog(dialog as unknown as HTMLElement,trigger as unknown as HTMLElement);
 result.focus();cleanup();assert.equal(c.doc.activeElement,result);assert.equal(c.listeners.size,0);
});
test('a hidden or disabled outside focus does not prevent restoration to the trigger',()=>{
 for(const state of ['hidden','disabled']){
  const c=context(),trigger=c.node(),dialog=c.surface(),other=c.node();
  const cleanup=focusDialog(dialog as unknown as HTMLElement,trigger as unknown as HTMLElement);
  other.focus();if(state==='hidden')other.getClientRects=()=>[];else other.matches=()=>true;
  cleanup();assert.equal(c.doc.activeElement,trigger);
 }
});
test('a non-dismissable decision does not process Escape and cannot restore a disconnected trigger', () => {
  const c = context(), trigger = c.node(), dialog = c.surface();
  const cleanup = focusDialog(dialog as unknown as HTMLElement, trigger as unknown as HTMLElement);
  assert.equal(c.key('Escape'), 0);
  trigger.isConnected = false;
  cleanup(); assert.notEqual(c.doc.activeElement, trigger); assert.equal(c.listeners.size, 0);
});

test('closing after a trigger disappears restores its persistent local section heading', () => {
  const c = context(), trigger = c.node(), heading = c.node(), dialog = c.surface();
  const cleanup = focusDialog(dialog as unknown as HTMLElement, trigger as unknown as HTMLElement,
    undefined, heading as unknown as HTMLElement);
  trigger.isConnected = false;
  cleanup();
  assert.equal(c.doc.activeElement, heading);
  assert.equal(c.listeners.size, 0);
});

test('a hidden trigger uses the visible section fallback, not an invisible control', () => {
  const c = context(), trigger = c.node(), heading = c.node(), dialog = c.surface();
  const cleanup = focusDialog(dialog as unknown as HTMLElement, trigger as unknown as HTMLElement,
    undefined, heading as unknown as HTMLElement);
  trigger.getClientRects = () => [];
  cleanup();
  assert.equal(c.doc.activeElement, heading);
});

test('a disabled trigger uses the section fallback instead of losing focus', () => {
  const c = context(), trigger = c.node(), heading = c.node(), dialog = c.surface();
  const cleanup = focusDialog(dialog as unknown as HTMLElement, trigger as unknown as HTMLElement,
    undefined, heading as unknown as HTMLElement);
  trigger.matches = () => true;
  cleanup();
  assert.equal(c.doc.activeElement, heading);
});

test('a dialog opened with document body focused returns to the meaningful fallback',()=>{
 const c=context(),body=c.node(),heading=c.node(),dialog=c.surface();
 Object.assign(c.doc,{body});
 const cleanup=focusDialog(dialog as unknown as HTMLElement,body as unknown as HTMLElement,undefined,heading as unknown as HTMLElement);
 cleanup();assert.equal(c.doc.activeElement,heading);
});

test('an active parent decision has priority over a fallback behind the modal', () => {
  const c = context(), trigger = c.node(), lower = c.surface(), upper = c.surface(), fallback = c.node();
  const lowerCleanup = focusDialog(lower as unknown as HTMLElement, trigger as unknown as HTMLElement);
  const upperCleanup = focusDialog(upper as unknown as HTMLElement, lower.first as unknown as HTMLElement,
    undefined, fallback as unknown as HTMLElement);
  lower.first.isConnected = false;
  upperCleanup();
  assert.equal(c.doc.activeElement, lower.heading);
  lowerCleanup();
  assert.equal(c.doc.activeElement, trigger);
});
test('dialog resolves a replacement heading only after its original screen is removed',()=>{
 const c=context(),trigger=c.node(),oldHeading=c.node(),newHeading=c.node(),dialog=c.surface();
 let target=oldHeading;
 const cleanup=focusDialog(dialog as unknown as HTMLElement,trigger as unknown as HTMLElement,
  undefined,()=>target as unknown as HTMLElement);
 trigger.isConnected=false;oldHeading.isConnected=false;target=newHeading;
 cleanup();assert.equal(c.doc.activeElement,newHeading);
});
