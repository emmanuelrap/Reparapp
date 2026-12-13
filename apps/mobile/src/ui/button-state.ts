type ButtonState = { expanded?: boolean; selected?: boolean; busy: boolean };
type AttributeTarget = Pick<HTMLElement, 'setAttribute' | 'removeAttribute'>;

// Paper's public touchableRef identifies its real keyboard target on web.
export function syncButtonState(target: AttributeTarget, state: ButtonState) {
  for (const [attribute, value] of [
    ['aria-expanded', state.expanded], ['aria-pressed', state.selected], ['aria-busy', state.busy],
  ] as const) {
    if (value === undefined) target.removeAttribute(attribute);
    else target.setAttribute(attribute, String(value));
  }
}
