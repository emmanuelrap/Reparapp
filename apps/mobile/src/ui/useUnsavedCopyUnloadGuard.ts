import {useEffect} from 'react';
import {Platform} from 'react-native';

// Browsers may suppress their own prompt (especially on mobile); this is not persistence.
export function guardUnsavedCopyUnload(target: Pick<Window,'addEventListener'|'removeEventListener'>) {
  const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
  target.addEventListener('beforeunload', onBeforeUnload as EventListener);
  return () => target.removeEventListener('beforeunload', onBeforeUnload as EventListener);
}

export function useUnsavedCopyUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active || Platform.OS !== 'web' || typeof window === 'undefined') return;
    return guardUnsavedCopyUnload(window);
  }, [active]);
}
