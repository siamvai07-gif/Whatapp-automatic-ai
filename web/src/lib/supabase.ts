import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'siam-wa-auth',
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
});

/** Client that authenticates to admin-only RLS policies with an admin session token. */
export function adminClient(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: 'siam-wa-admin' },
    global: {
      headers: { 'x-admin-token': token },
    },
    realtime: { params: { eventsPerSecond: 5 } },
  });
}

/** RPC caller for admin functions that take the token as a parameter. */
export async function adminRpc<T = unknown>(
  fn: string,
  args: Record<string, unknown> = {},
  token?: string
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, {
    body: { ...args, ...(token ? { p_token: token } : {}) },
  } as never);
  if (error) throw error;
  return data as T;
}
