import { supabase } from './supabase';
import { adminClient } from './supabase';

const TOKEN_KEY = 'siam-wa-admin-token';

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** Server-side master key verification → issues an admin session token. */
export async function adminLogin(masterKey: string): Promise<string> {
  const { data, error } = await supabase.rpc('wa_admin_login', { p_key: masterKey });
  if (error) {
    if (error.message?.includes('RATE_LIMITED')) throw new Error('Too many attempts. Try again in 15 minutes.');
    throw new Error('Invalid master admin key');
  }
  const token = (data as { token: string })?.token;
  if (!token) throw new Error('No session token returned');
  setAdminToken(token);
  return token;
}

export async function adminLogout(): Promise<void> {
  const token = getAdminToken();
  if (token) {
    try {
      await supabase.rpc('wa_admin_logout', { p_token: token });
    } catch {
      /* ignore */
    }
  }
  setAdminToken(null);
}

export function adminDb(token: string) {
  return adminClient(token);
}

export async function adminRunSql(token: string, sql: string) {
  const { data, error } = await supabase.rpc('wa_admin_run_sql', { p_token: token, p_sql: sql });
  if (error) throw new Error(error.message);
  return data as { type: 'select' | 'command'; rows?: Record<string, unknown>[]; row_count?: number };
}

export async function adminRotateKey(token: string, newKey: string) {
  const { error } = await supabase.rpc('wa_admin_rotate_master_key', {
    p_token: token,
    p_new_key: newKey,
  });
  if (error) throw new Error(error.message);
}

/** Validate token by touching an admin-only policy. */
export async function adminValidate(token: string): Promise<boolean> {
  const db = adminClient(token);
  const { error } = await db.from('wa_admin_sessions').select('token').limit(1);
  return !error;
}
