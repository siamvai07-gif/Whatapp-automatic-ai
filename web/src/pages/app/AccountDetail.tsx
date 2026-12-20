import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, BrainCircuit, Download, KeyRound, MessageSquare, QrCode, Save, Sparkles, UserPlus,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { AiProviderCatalog, WaAccount } from '../../lib/types';
import { downloadCsv, fmtNum, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Input, PageLoader, Select, Stat, StatusDot, Textarea, Toggle } from '../../ui';

export default function AccountDetail() {
  const { id } = useParams();
  const { user, featureEnabled } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState<WaAccount | null>(null);
  const [saving, setSaving] = useState(false);

  const account = useAsync(async () => {
    const { data, error } = await supabase.from('wa_accounts').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data as WaAccount | null;
  }, [id]);

  const providers = useAsync(async () => {
    const { data } = await supabase.from('wa_ai_provider_catalog').select('*').eq('enabled', true);
    return (data as AiProviderCatalog[]) ?? [];
  }, []);

  const usage = useAsync(async () => {
    const since = new Date(Date.now() - 14 * 86400_000).toISOString();
    const { data } = await supabase
      .from('wa_usage_events')
      .select('event_type, count, created_at')
      .eq('account_id', id)
      .gte('created_at', since);
    return data ?? [];
  }, [id]);

  useEffect(() => {
    if (account.data) setForm(account.data);
  }, [account.data]);

  useRealtime('wa_accounts', (p) => {
    if ((p.new as WaAccount)?.id === id) {
      account.reload();
    }
  });

  if (account.loading) return <PageLoader label="Loading account…" />;
  if (!form) {
    return (
      <div className="page">
        <p className="text-ink-muted">Account not found.</p>
        <Link to="/app/accounts" className="btn-ghost mt-4 inline-flex">Back to accounts</Link>
      </div>
    );
  }

  const set = <K extends keyof WaAccount>(key: K, value: WaAccount[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  async function save() {
    if (!form) return;
    setSaving(true);
    const { error } = await supabase
      .from('wa_accounts')
      .update({
        name: form.name,
        auto_reply_enabled: form.auto_reply_enabled,
        welcome_enabled: form.welcome_enabled,
        keyword_reply_enabled: form.keyword_reply_enabled,
        ai_enabled: form.ai_enabled,
        ai_provider_id: form.ai_provider_id,
        ai_prompt: form.ai_prompt,
        ai_history_length: form.ai_history_length,
        welcome_message: form.welcome_message,
        away_message: form.away_message,
        away_enabled: form.away_enabled,
        lead_capture_enabled: form.lead_capture_enabled,
        followup_enabled: form.followup_enabled,
      })
      .eq('id', form.id);
    setSaving(false);
    if (error) return toast('error', error.message);
    toast('success', 'Account settings saved');
    await account.reload();
  }

  async function exportMessages() {
    const { data } = await supabase
      .from('wa_messages')
      .select('chat_jid, direction, message_type, text, created_at')
      .eq('account_id', id)
      .order('created_at', { ascending: false })
      .limit(5000);
    if (!data?.length) return toast('info', 'No messages to export yet');
    downloadCsv(`wa-messages-${id}.csv`, data as Record<string, unknown>[]);
    toast('success', `Exported ${data.length} messages`);
  }

  return (
    <div className="page">
      <Link to="/app/accounts" className="inline-flex items-center gap-2 text-ink-muted hover:text-ink text-sm">
        <ArrowLeft className="h-4 w-4" /> Accounts
      </Link>

      <div className="flex items-start justify-between gap-3 mt-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">{form.name}</h1>
          <div className="flex items-center gap-2 mt-1.5">
            <Badge tone={form.status === 'connected' ? 'green' : form.status === 'error' ? 'red' : 'neutral'}>
              <StatusDot status={form.status} /> {form.status.replace('_', ' ')}
            </Badge>
            {form.phone_number && <span className="text-xs text-ink-muted">+{form.phone_number}</span>}
          </div>
        </div>
        <Button onClick={save} loading={saving} size="sm"><Save className="h-4 w-4" /> Save</Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <Stat label="Messages in" value={fmtNum(form.messages_in)} tone="blue" />
        <Stat label="Messages out" value={fmtNum(form.messages_out)} />
        <Stat label="Last seen" value={timeAgo(form.last_seen)} tone="purple" />
        <Stat label="Created" value={timeAgo(form.created_at)} tone="yellow" />
      </div>

      {/* Connection */}
      {(form.status !== 'connected') && (
        <Card className="mt-5">
          <h2 className="section-title flex items-center gap-2"><QrCode className="h-5 w-5 text-emerald-bright" /> Connection</h2>
          <p className="text-sm text-ink-muted mt-2">
            {form.qr_payload
              ? 'A QR code is live — scan it from WhatsApp → Linked Devices.'
              : form.pairing_code
              ? `Pairing code active: ${form.pairing_code}`
              : 'This account is not connected. Go to the Accounts tab to generate a QR or pairing code.'}
          </p>
          <div className="flex gap-2 mt-4">
            <Link to="/app/accounts" className="btn-ghost !py-2.5 text-sm"><QrCode className="h-4 w-4" /> Open connection panel</Link>
          </div>
        </Card>
      )}

      {/* Automation settings */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Sparkles className="h-5 w-5 text-emerald-bright" /> Automation</h2>
        <div className="mt-3 space-y-1">
          <Toggle
            checked={form.auto_reply_enabled}
            onChange={(v) => set('auto_reply_enabled', v)}
            label="Auto reply"
            description="Send the away message to every incoming chat when you're unavailable"
            disabled={!featureEnabled('auto_reply')}
          />
          {form.auto_reply_enabled && (
            <Textarea
              label="Away message"
              rows={2}
              value={form.away_message ?? ''}
              onChange={(e) => set('away_message', e.target.value)}
              placeholder="Thanks for reaching out! We'll reply shortly."
            />
          )}
          <Toggle
            checked={form.welcome_enabled}
            onChange={(v) => set('welcome_enabled', v)}
            label="Welcome message"
            description="Greet first-time contacts automatically"
            disabled={!featureEnabled('welcome_message')}
          />
          {form.welcome_enabled && (
            <Textarea
              label="Welcome text"
              rows={2}
              value={form.welcome_message ?? ''}
              onChange={(e) => set('welcome_message', e.target.value)}
              placeholder="👋 Welcome! How can we help you today?"
            />
          )}
          <Toggle
            checked={form.keyword_reply_enabled}
            onChange={(v) => set('keyword_reply_enabled', v)}
            label="Keyword replies"
            description="Use the rules configured in Automations"
            disabled={!featureEnabled('keyword_reply')}
          />
          <Toggle
            checked={form.lead_capture_enabled}
            onChange={(v) => set('lead_capture_enabled', v)}
            label="Lead capture"
            description="Extract phone numbers & emails from incoming messages into CRM"
            disabled={!featureEnabled('lead_generation')}
          />
          <Toggle
            checked={form.followup_enabled}
            onChange={(v) => set('followup_enabled', v)}
            label="Follow-ups"
            description="Send scheduled follow-up reminders from the CRM"
            disabled={!featureEnabled('follow_ups')}
          />
        </div>
      </Card>

      {/* AI settings */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><BrainCircuit className="h-5 w-5 text-emerald-bright" /> AI replies</h2>
        <div className="mt-3 space-y-4">
          <Toggle
            checked={form.ai_enabled}
            onChange={(v) => set('ai_enabled', v)}
            label="AI smart replies"
            description="Answer messages automatically with AI when no keyword rule matches"
            disabled={!featureEnabled('ai_replies')}
          />
          {form.ai_enabled && (
            <>
              <Select
                label="AI provider"
                value={form.ai_provider_id ?? ''}
                onChange={(e) => set('ai_provider_id', e.target.value || null)}
              >
                <option value="">System default</option>
                {(providers.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.provider} · {p.model})
                  </option>
                ))}
              </Select>
              <Textarea
                label="Custom instructions (system prompt)"
                rows={3}
                value={form.ai_prompt ?? ''}
                onChange={(e) => set('ai_prompt', e.target.value)}
                placeholder={`You are the assistant for ${form.name}. Be friendly and concise...`}
              />
              <Select
                label="Conversation memory"
                value={String(form.ai_history_length)}
                onChange={(e) => set('ai_history_length', Number(e.target.value))}
              >
                <option value="4">Last 4 messages</option>
                <option value="8">Last 8 messages</option>
                <option value="12">Last 12 messages</option>
                <option value="24">Last 24 messages</option>
              </Select>
            </>
          )}
        </div>
      </Card>

      {/* Utilities */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Download className="h-5 w-5 text-emerald-bright" /> Data</h2>
        <div className="flex flex-wrap gap-2 mt-4">
          <Button variant="ghost" size="sm" onClick={exportMessages}>
            <MessageSquare className="h-4 w-4" /> Export chat history (CSV)
          </Button>
          <Link to="/app/leads" className="btn-ghost !py-2 text-sm"><UserPlus className="h-4 w-4" /> View captured leads</Link>
          <Link to="/app/automations" className="btn-ghost !py-2 text-sm"><KeyRound className="h-4 w-4" /> Keyword rules</Link>
        </div>
      </Card>
    </div>
  );
}
