import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { WorkshopReadError, workshopErrorMessage } from '../data/workshop-read';

// Only memory caching, scoped by loader identity. A new actor/workshop cannot see prior content.
export function useRemoteResource<T>(load: (signal: AbortSignal) => Promise<T>, keepOnNetworkError = true, formatError: (error: unknown) => string = workshopErrorMessage) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    owner: typeof load; data?: T; loading: boolean; error: string;
  }>({ owner: load, loading: true, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    setState(previous => ({ owner: load, data: previous.owner === load ? previous.data : undefined, loading: true, error: '' }));
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ owner: load, data, loading: false, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setState(previous => ({ owner: load,
        data: keepOnNetworkError && error instanceof WorkshopReadError && error.code === 'UNAVAILABLE' && previous.owner === load ? previous.data : undefined,
        loading: false, error: formatError(error) }));
    });
    return () => controller.abort();
  }, [attempt, load, keepOnNetworkError, formatError]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { data: state.owner === load ? state.data : undefined, loading: state.owner === load ? state.loading : true,
    error: state.owner === load ? state.error : '', retry };
}
export function useRefreshOnFocus(retry: () => void) {
  const initialized = useRef(false);
  useFocusEffect(useCallback(() => {
    if (initialized.current) retry();
    initialized.current = true;
  }, [retry]));
}

// Retained panels keep drafts mounted, but must reread when explicitly reopened.
// The first reveal already triggers the resource's initial load.
export function useRefreshOnReveal(visible: boolean, retry: () => void) {
  const previous = useRef(visible);
  useEffect(() => {
    if (visible && !previous.current) retry();
    previous.current = visible;
  }, [visible, retry]);
}
