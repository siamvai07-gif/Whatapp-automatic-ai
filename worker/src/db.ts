import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AiProviderRow, FollowUpRow, JobRow, RuleRow, WaAccountRow, WorkflowRow,
} from './types.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  '';

if (!SUPABASE_URL || !SERVICE_KEY) {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    // Test environment — allow importing pure modules without credentials.
    console.warn('[worker] running in test mode without Supabase credentials');
  } else {
    console.error('[worker] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables');
    process.exit(1);
  }
}

export const db: SupabaseClient = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SERVICE_KEY || 'placeholder-service-key',
  {
    auth: { persistSession: false, autoRefreshToken: false },
  }
);

export function log(...args: unknown[]): void {
  console.log(new Date().toISOString(), ...args);
}

export function logErr(...args: unknown[]): void {
  console.error(new Date().toISOString(), '[error]', ...args);
}

/* ---------------- accounts ---------------- */
export async function listAccounts(): Promise<WaAccountRow[]> {
  const { data, error } = await db.from('wa_accounts').select('*').order('created_at');
  if (error) throw error;
  return (data ?? []) as WaAccountRow[];
}

export async function getAccount(id: string): Promise<WaAccountRow | null> {
  const { data } = await db.from('wa_accounts').select('*').eq('id', id).maybeSingle();
  return (data as WaAccountRow) ?? null;
}

export async function updateAccount(id: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await db.from('wa_accounts').update(patch).eq('id', id);
  if (error) logErr('updateAccount failed', error.message);
}

/* ---------------- jobs ---------------- */
export async function fetchPendingJobs(limit = 10): Promise<JobRow[]> {
  const { data, error } = await db
    .from('wa_jobs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as JobRow[];
}

export async function completeJob(id: string, result: Record<string, unknown> = {}): Promise<void> {
  await db.from('wa_jobs').update({ status: 'done', result, processed_at: new Date().toISOString() }).eq('id', id);
}

export async function failJob(id: string, error: string): Promise<void> {
  await db.from('wa_jobs').update({ status: 'failed', error, processed_at: new Date().toISOString() }).eq('id', id);
}

/* ---------------- auth state store ---------------- */
export async function readAuthState(accountId: string): Promise<Array<{ key: string; value: unknown }>> {
  const { data, error } = await db.from('wa_auth_state').select('key, value').eq('account_id', accountId);
  if (error) return [];
  return (data ?? []) as Array<{ key: string; value: unknown }>;
}

export async function writeAuthState(accountId: string, key: string, value: unknown): Promise<void> {
  const { error } = await db
    .from('wa_auth_state')
    .upsert({ account_id: accountId, key, value: value as never }, { onConflict: 'account_id,key' });
  if (error) logErr('writeAuthState failed', key, error.message);
}

export async function writeAuthStateBatch(accountId: string, items: Array<{ key: string; value: unknown }>): Promise<void> {
  if (!items.length) return;
  const { error } = await db
    .from('wa_auth_state')
    .upsert(items.map((i) => ({ account_id: accountId, key: i.key, value: i.value as never })), { onConflict: 'account_id,key' });
  if (error) {
    logErr('writeAuthStateBatch failed', error.message);
    throw error;
  }
}

export async function clearAuthState(accountId: string): Promise<void> {
  await db.from('wa_auth_state').delete().eq('account_id', accountId);
}

export async function deleteAuthKeys(accountId: string, keys: string[]): Promise<void> {
  if (!keys.length) return;
  await db.from('wa_auth_state').delete().eq('account_id', accountId).in('key', keys);
}

/* ---------------- rules / providers / workflows ---------------- */
export async function fetchRules(accountId: string, userId: string): Promise<RuleRow[]> {
  const { data } = await db
    .from('wa_automation_rules')
    .select('*')
    .eq('enabled', true)
    .or(`account_id.eq.${accountId},account_id.is.null`)
    .eq('user_id', userId)
    .order('priority', { ascending: false });
  return (data ?? []) as RuleRow[];
}

export async function bumpRuleTrigger(id: string): Promise<void> {
  const { error } = await db.rpc('wa_bump_rule_trigger', { p_rule_id: id });
  if (error) {
    const { data } = await db.from('wa_automation_rules').select('trigger_count').eq('id', id).maybeSingle();
    await db
      .from('wa_automation_rules')
      .update({ trigger_count: Number((data as { trigger_count: number })?.trigger_count ?? 0) + 1 })
      .eq('id', id);
  }
}

export async function fetchProvider(providerId: string | null): Promise<AiProviderRow | null> {
  let query = db.from('wa_ai_providers').select('*').eq('enabled', true);
  if (providerId) query = query.eq('id', providerId);
  else query = query.eq('is_default', true);
  const { data } = await query.maybeSingle();
  if (data) return data as AiProviderRow;
  if (providerId) {
    const { data: fallback } = await db.from('wa_ai_providers').select('*').eq('enabled', true).eq('is_default', true).maybeSingle();
    return (fallback as AiProviderRow) ?? null;
  }
  return null;
}

export async function fetchWorkflows(accountId: string, userId: string): Promise<WorkflowRow[]> {
  const { data } = await db
    .from('wa_workflows')
    .select('*')
    .eq('enabled', true)
    .or(`account_id.eq.${accountId},account_id.is.null`)
    .eq('user_id', userId);
  return (data ?? []) as WorkflowRow[];
}

export async function bumpWorkflowRun(id: string): Promise<void> {
  const { data } = await db.from('wa_workflows').select('runs').eq('id', id).maybeSingle();
  await db
    .from('wa_workflows')
    .update({ runs: Number((data as { runs: number })?.runs ?? 0) + 1, last_run_at: new Date().toISOString() })
    .eq('id', id);
}

/* ---------------- chats + messages ---------------- */
export async function upsertChat(args: {
  accountId: string;
  userId: string;
  chatJid: string;
  isGroup: boolean;
  lastMessage: string | null;
  contactName?: string | null;
  incrementUnread?: boolean;
}): Promise<string | null> {
  const nowIso = new Date().toISOString();
  const { data: existing } = await db
    .from('wa_chats')
    .select('id, unread_count')
    .eq('account_id', args.accountId)
    .eq('chat_jid', args.chatJid)
    .maybeSingle();

  if (existing) {
    await db
      .from('wa_chats')
      .update({
        last_message: args.lastMessage,
        last_message_at: nowIso,
        unread_count: args.incrementUnread ? Number((existing as { unread_count: number }).unread_count) + 1 : 0,
        ...(args.contactName ? { contact_name: args.contactName } : {}),
      })
      .eq('id', (existing as { id: string }).id);
    return (existing as { id: string }).id;
  }

  const { data: created } = await db
    .from('wa_chats')
    .insert({
      account_id: args.accountId,
      user_id: args.userId,
      chat_jid: args.chatJid,
      is_group: args.isGroup,
      last_message: args.lastMessage,
      last_message_at: nowIso,
      contact_name: args.contactName ?? null,
      unread_count: args.incrementUnread ? 1 : 0,
    })
    .select('id')
    .single();
  return (created as { id: string } | null)?.id ?? null;
}

export async function insertMessage(args: {
  accountId: string;
  userId: string;
  chatId: string | null;
  chatJid: string;
  senderJid: string | null;
  direction: 'in' | 'out';
  text: string | null;
  messageType: string;
  isAutomated: boolean;
  automationType: string | null;
  timestamp: string;
  waMessageId?: string | null;
}): Promise<void> {
  await db.from('wa_messages').insert({
    account_id: args.accountId,
    user_id: args.userId,
    chat_id: args.chatId,
    chat_jid: args.chatJid,
    sender_jid: args.senderJid,
    direction: args.direction,
    message_type: args.messageType,
    text: args.text,
    is_automated: args.isAutomated,
    automation_type: args.automationType,
    wa_timestamp: args.timestamp,
    wa_message_id: args.waMessageId ?? null,
    created_at: new Date().toISOString(),
  });
}

/** Track WhatsApp delivery lifecycle (sent → delivered → read) via messages.update events. */
export async function updateMessageStatus(accountId: string, waMessageId: string, status: string): Promise<void> {
  await db
    .from('wa_messages')
    .update({ status })
    .eq('account_id', accountId)
    .eq('wa_message_id', waMessageId);
}

export async function bumpMessageCounters(accountId: string, direction: 'in' | 'out'): Promise<void> {
  const { data } = await db.from('wa_accounts').select('messages_in, messages_out').eq('id', accountId).maybeSingle();
  const row = data as { messages_in: number; messages_out: number } | null;
  if (!row) return;
  await db
    .from('wa_accounts')
    .update(
      direction === 'in'
        ? { messages_in: Number(row.messages_in) + 1 }
        : { messages_out: Number(row.messages_out) + 1 }
    )
    .eq('id', accountId);
}

/* ---------------- contacts / leads ---------------- */
export async function upsertLead(args: {
  userId: string;
  accountId: string;
  phone?: string;
  email?: string;
  name?: string | null;
  source: string;
}): Promise<void> {
  const phone = args.phone ?? '';
  const { data: existing } = await db
    .from('wa_contacts')
    .select('id')
    .eq('user_id', args.userId)
    .or(phone ? `phone.eq.${phone}` : `email.eq.${args.email ?? ''}`)
    .maybeSingle();
  if (existing) {
    await db
      .from('wa_contacts')
      .update({ last_contacted_at: new Date().toISOString(), ...(args.name ? { name: args.name } : {}) })
      .eq('id', (existing as { id: string }).id);
    return;
  }
  await db.from('wa_contacts').insert({
    user_id: args.userId,
    account_id: args.accountId,
    phone: phone || 'unknown',
    email: args.email ?? null,
    name: args.name ?? null,
    source: args.source,
    tags: ['auto-captured'],
    status: 'new',
  });
}

/* ---------------- follow-ups ---------------- */
export async function fetchDueFollowUps(): Promise<FollowUpRow[]> {
  const { data } = await db
    .from('wa_follow_ups')
    .select('*')
    .eq('status', 'scheduled')
    .lte('scheduled_at', new Date().toISOString())
    .limit(20);
  return (data ?? []) as FollowUpRow[];
}

export async function markFollowUp(id: string, status: string): Promise<void> {
  await db
    .from('wa_follow_ups')
    .update({ status, sent_at: status === 'sent' ? new Date().toISOString() : null })
    .eq('id', id);
}

/* ---------------- usage + worker heartbeat ---------------- */
export async function recordUsage(userId: string, accountId: string | null, eventType: string, count = 1): Promise<void> {
  await db.from('wa_usage_events').insert({ user_id: userId, account_id: accountId, event_type: eventType, count });
}

export async function heartbeat(info: Record<string, unknown> = {}): Promise<void> {
  const { data } = await db.from('wa_accounts').select('status');
  const connected = (data ?? []).filter((r) => (r as { status: string }).status === 'connected').length;
  await db.from('wa_worker_status').upsert(
    {
      id: 'main',
      status: 'online',
      version: '1.0.0',
      accounts_connected: connected,
      last_heartbeat: new Date().toISOString(),
      info,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}
