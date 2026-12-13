// Web-only enhancement around Paper's existing modal; never changes native back behavior.
const activeDialogs = new WeakMap<Document, HTMLElement[]>();
export function focusDialog(surface: HTMLElement, previous: HTMLElement | null, dismiss?: () => void, fallback: HTMLElement | null | (() => HTMLElement | null) = null) {
  const document = surface.ownerDocument;
  const stack = activeDialogs.get(document) ?? [];
  stack.push(surface); activeDialogs.set(document, stack);
  const heading = surface.querySelector<HTMLElement>('[role="heading"],h1,h2,h3');
  const entry = heading ?? surface;
  const oldTabIndex = entry.getAttribute('tabindex');
  entry.tabIndex = -1;
  surface.setAttribute('role', 'dialog');
  surface.setAttribute('aria-modal', 'true');
  if (heading?.textContent) surface.setAttribute('aria-label', heading.textContent);
  entry.focus();
  const visibleControls = () => Array.from(surface.querySelectorAll<HTMLElement>(
    'button,a[href],input,textarea,select,[tabindex="0"]',
  )).filter(element => !element.matches(':disabled,[aria-disabled="true"]') && element.getClientRects().length > 0);
  const keydown = (event: KeyboardEvent) => {
    if (stack.at(-1) !== surface) return;
    if (event.key === 'Escape' && dismiss) { event.preventDefault(); event.stopPropagation(); dismiss(); return; }
    if (event.key !== 'Tab') return;
    const controls = visibleControls(), first = controls[0], last = controls.at(-1);
    if (!first) { event.preventDefault(); entry.focus(); return; }
    const active = surface.ownerDocument.activeElement;
    if (event.shiftKey && (active === first || active === entry || !surface.contains(active))) {
      event.preventDefault(); last!.focus();
    } else if (!event.shiftKey && (active === last || !surface.contains(active))) {
      event.preventDefault(); first.focus();
    }
  };
  surface.ownerDocument.addEventListener('keydown', keydown, true);
  return () => {
    surface.ownerDocument.removeEventListener('keydown', keydown, true);
    const wasTop = stack.at(-1) === surface;
    const index = stack.indexOf(surface); if (index >= 0) stack.splice(index, 1);
    if (oldTabIndex === null) entry.removeAttribute('tabindex'); else entry.setAttribute('tabindex', oldTabIndex);
    // Removing an underlying dialog must not steal focus from the current decision.
    if (!wasTop) return;
    // A result or another deliberate control may already have taken focus while the
    // dialog was being removed. Do not overwrite that newer focus with its origin.
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement && active.isConnected && active.getClientRects().length && !active.matches(':disabled,[aria-disabled="true"]') && !surface.contains(active)) return;
    if (previous && previous!==document.body && previous!==document.documentElement && previous.isConnected && previous.getClientRects().length && !previous.matches(':disabled,[aria-disabled="true"]')) { previous.focus(); return; }
    const parent = stack.at(-1);
    if (parent) {
      (parent.querySelector<HTMLElement>('[role="heading"],h1,h2,h3') ?? parent).focus();
      return;
    }
    const target = typeof fallback === 'function' ? fallback() : fallback;
    if (target?.isConnected && target.getClientRects().length) target.focus();
  };
}
