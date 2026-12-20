import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

/** Async data loader with reload support. */
export function useAsync<T>(
  fn: () => Promise<T>,
  deps: unknown[] = []
): { data: T | null; loading: boolean; error: string | null; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fnRef
      .current()
      .then((r) => alive && setData(r))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload };
}

/** Subscribe to postgres changes on a table (filtered client-side). */
export function useRealtime<T extends { id?: string }>(
  table: string,
  onChange: (payload: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: T; old: T }) => void,
  enabled = true
) {
  const cbRef = useRef(onChange);
  cbRef.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    const channel = supabase
      .channel(`rt-${table}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes' as never, { event: '*', schema: 'public', table } as never, (payload: unknown) => {
        const p = payload as { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: T; old: T };
        cbRef.current(p);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [table, enabled]);
}

/** Poll-based heartbeat age display. */
export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Create a job for the worker. */
export async function createJob(
  userId: string,
  type: string,
  payload: Record<string, unknown> = {},
  accountId?: string | null
) {
  const { data, error } = await supabase
    .from('wa_jobs')
    .insert({ user_id: userId, account_id: accountId ?? null, type, payload })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Record a usage event (also used by the worker). */
export async function recordUsage(
  userId: string,
  eventType: string,
  accountId?: string | null,
  count = 1
) {
  await supabase
    .from('wa_usage_events')
    .insert({ user_id: userId, account_id: accountId ?? null, event_type: eventType, count });
}
