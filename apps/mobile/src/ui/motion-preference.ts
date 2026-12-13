type MotionSource = {
  read: () => Promise<boolean>;
  listen: (changed: (reduced: boolean) => void) => () => void;
};

// One platform listener, shared by all loading indicators. Unknown means static.
export function createMotionPreference(source: MotionSource) {
  let reduced = true, revision = 0;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const update = (value: boolean) => {
    if (reduced === value) return;
    reduced = value;
    listeners.forEach(listener => listener());
  };
  return {
    getSnapshot: () => reduced,
    getServerSnapshot: () => true,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        const started = ++revision;
        let active = true;
        try {
          const unsubscribe = source.listen(value => { if (active) { ++revision; update(value); } });
          stop = () => { active = false; unsubscribe(); };
          void source.read().then(value => {
            if (active && revision === started && listeners.size) update(value);
          }).catch(() => { if (active && revision === started) update(true); });
        } catch { update(true); }
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          ++revision;
          stop?.();
          stop = undefined;
          reduced = true;
        }
      };
    },
  };
}
