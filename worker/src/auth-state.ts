import type { AuthenticationCreds, AuthenticationState, SignalDataTypeMap } from '@whiskeysockets/baileys';
import { initAuthCreds, BufferJSON } from '@whiskeysockets/baileys';
import { log, logErr, readAuthState, writeAuthStateBatch, deleteAuthKeys, clearAuthState } from './db.js';

/**
 * Supabase-persisted Baileys auth state.
 * Session keys live in `wa_auth_state` so any worker instance can resume
 * connections and restarts never lose WhatsApp sessions.
 */
export async function useSupabaseAuthState(accountId: string): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  clear: () => Promise<void>;
}> {
  const rows = await readAuthState(accountId);
  const cache = new Map<string, unknown>();
  for (const row of rows) {
    try {
      cache.set(row.key, JSON.parse(JSON.stringify(row.value), BufferJSON.reviver));
    } catch (e) {
      logErr('auth-state parse failed', row.key);
    }
  }

  const creds = (cache.get('creds') as AuthenticationCreds) ?? initAuthCreds();

  // pending writes keyed by key name so only the latest value per key is persisted
  const pending = new Map<string, unknown>();
  const pendingDeletes = new Set<string>();
  let flushing = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function flush(): Promise<void> {
    if (flushing) return;
    flushing = true;
    try {
      while (pending.size || pendingDeletes.size) {
        const writes = [...pending.entries()];
        const deletes = [...pendingDeletes];
        pending.clear();
        pendingDeletes.clear();
        try {
          await writeAuthStateBatch(
            accountId,
            writes.map(([key, value]) => ({ key, value: JSON.parse(JSON.stringify(value, BufferJSON.replacer)) }))
          );
          await deleteAuthKeys(accountId, deletes);
        } catch (e) {
          logErr('auth-state flush failed, will retry', e instanceof Error ? e.message : e);
          for (const [k, v] of writes) if (!pending.has(k)) pending.set(k, v);
          for (const k of deletes) pendingDeletes.add(k);
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    } finally {
      flushing = false;
    }
  }

  function schedule(): void {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, 150);
  }

  function enqueue(key: string, value: unknown): void {
    cache.set(key, value);
    pending.set(key, value);
    pendingDeletes.delete(key);
    schedule();
  }

  const state: AuthenticationState = {
    creds,
    keys: {
      get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
        const result: { [id: string]: SignalDataTypeMap[T] } = {};
        for (const id of ids) {
          const value = cache.get(`${type}:${id}`);
          if (value !== undefined) result[id] = value as SignalDataTypeMap[T];
        }
        return result;
      },
      set: async (data: Record<string, Record<string, unknown>>) => {
        for (const type of Object.keys(data)) {
          const entries = data[type] ?? {};
          for (const id of Object.keys(entries)) {
            const value = entries[id];
            if (value === undefined || value === null) {
              cache.delete(`${type}:${id}`);
              pending.delete(`${type}:${id}`);
              pendingDeletes.add(`${type}:${id}`);
              schedule();
              continue;
            }
            enqueue(`${type}:${id}`, value);
          }
        }
      },
    },
  };

  return {
    state,
    saveCreds: async () => enqueue('creds', state.creds),
    clear: async () => {
      cache.clear();
      pending.clear();
      pendingDeletes.clear();
      await clearAuthState(accountId);
      log('[auth] cleared session store for', accountId);
    },
  };
}
