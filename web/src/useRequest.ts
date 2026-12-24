import { useEffect, useState } from 'react';
import type { ApiError } from './api';

interface RequestState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
}

/**
 * Loads data when the component mounts and again when `load` changes, so pass a stable function.
 * The previous data stays available during a reload. Answers to outdated requests are ignored.
 */
export function useRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<RequestState<T>>({ data: null, error: null, loading: true });
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const update = (changes: Partial<RequestState<T>>) => {
      if (!controller.signal.aborted) setState((previous) => ({ ...previous, ...changes }));
    };
    update({ loading: true });
    load(controller.signal).then(
      (data) => update({ data, error: null, loading: false }),
      (error: ApiError) => update({ error, loading: false }),
    );
    return () => controller.abort();
  }, [load, reloads]);

  return {
    ...state,
    reload: () => setReloads((count) => count + 1),
    setData: (data: T) => setState({ data, error: null, loading: false }),
  };
}
