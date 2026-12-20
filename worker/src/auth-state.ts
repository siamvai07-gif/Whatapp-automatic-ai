import type { AuthenticationCreds, AuthenticationState, SignalDataTypeMap } from '@whiskeysockets/baileys';
import { initAuthCreds, BufferJSON } from '@whiskeysockets/baileys';
import { log, logErr, readAuthState, writeAuthState, clearAuthState } from './db.js';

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

  const writeQueue: Array<{ key: string; value: unknown }> = [];
  let flushing = false;

  async function flush(): Promise<void> {
    if (flushing) return;
    flushing = true;
    try {
      while (writeQueue.length) {
        const batch = writeQueue.splice(0, writeQueue.length);
        for (const item of batch) {
          try {
            const serialized = JSON.parse(JSON.stringify(item.value, BufferJSON.replacer));
            await writeAuthState(accountId, item.key, serialized);
          } catch (e) {
            logErr('auth-state write failed', item.key);
          }
        }
      }
    } finally {
      flushing = false;
    }
  }

  function enqueue(key: string, value: unknown): void {
    cache.set(key, value);
    writeQueue.push({ key, value });
    void flush();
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
      writeQueue.length = 0;
      await clearAuthState(accountId);
      log('[auth] cleared session store for', accountId);
    },
  };
}
