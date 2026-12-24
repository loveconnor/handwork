import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText } from './use-git-repository';

/** Loads something for as long as `key` stays the same, keeping the last result on screen while it refreshes. */
export function useLoad<T>(key: string | undefined, load: () => Promise<T>): { data?: T; error: string; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ key?: string; data?: T; error: string; loading: boolean }>({ error: '', loading: false });
  const latest = useRef(load);
  latest.current = load;
  const run = useRef(0);
  const reload = useCallback(() => {
    if (key === undefined) return;
    const id = ++run.current;
    setState(current => ({ key, data: current.key === key ? current.data : undefined, error: '', loading: true }));
    latest.current().then(data => { if (id === run.current) setState({ key, data, error: '', loading: false }); })
      .catch(cause => { if (id === run.current) setState(current => ({ ...current, error: errorText(cause), loading: false })); });
  }, [key]);
  useEffect(() => { reload(); return () => { run.current++; }; }, [reload]);
  return { data: state.key === key ? state.data : undefined, error: state.key === key ? state.error : '', loading: state.key === key ? state.loading : key !== undefined, reload };
}
