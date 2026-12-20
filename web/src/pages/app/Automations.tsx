import { useState } from 'react';
import { Plus, Sparkles, Trash2, Wrench, Zap } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { AutomationRule, WaAccount } from '../../lib/types';
import { FEATURE_LABELS, FeatureKey, matchesRule } from '../../lib/automation';
import { timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, Select, Textarea, Toggle } from '../../ui';

export default function Automations() {
  const { user, limits, featureEnabled } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AutomationRule | null>(null);
  const [form, setForm] = useState({
    name: '',
    account_id: '',
    rule_type: 'keyword' as AutomationRule['rule_type'],
    keywords: '',
    match_type: 'contains' as AutomationRule['match_type'],
    response: '',
    delay: 0,
    priority: 0,
  });
  const [saving, setSaving] = useState(false);
  const [tester, setTester] = useState({ text: '', result: '' });

  const rules = useAsync(async () => {
    const { data } = await supabase.from('wa_automation_rules').select('*').order('priority', { ascending: false });
    return (data as AutomationRule[]) ?? [];
  }, [user?.id]);

  const accounts = useAsync(async () => {
    const { data } = await supabase.from('wa_accounts').select('id, name').order('created_at');
    return (data as Pick<WaAccount, 'id' | 'name'>[]) ?? [];
  }, [user?.id]);

  useRealtime('wa_automation_rules', () => rules.reload());

  function openAdd() {
    setEditing(null);
    setForm({ name: '', account_id: '', rule_type: 'keyword', keywords: '', match_type: 'contains', response: '', delay: 0, priority: 0 });
    setOpen(true);
  }

  function openEdit(r: AutomationRule) {
    setEditing(r);
    setForm({
      name: r.name,
      account_id: r.account_id ?? '',
      rule_type: r.rule_type,
      keywords: (r.trigger_keywords || []).join(', '),
      match_type: r.match_type,
      response: r.response_text ?? '',
      delay: r.delay_seconds,
      priority: r.priority,
    });
    setOpen(true);
  }

  async function save() {
    if (!user) return;
    if (!form.name.trim()) return toast('error', 'Rule name is required');
    if (!form.response.trim()) return toast('error', 'Reply text is required');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        account_id: form.account_id || null,
        rule_type: form.rule_type,
        trigger_keywords: form.keywords.split(',').map((k) => k.trim()).filter(Boolean),
        match_type: form.match_type,
        response_text: form.response.trim(),
        delay_seconds: Number(form.delay) || 0,
        priority: Number(form.priority) || 0,
        user_id: user.id,
      };
      const { error } = editing
        ? await supabase.from('wa_automation_rules').update(payload).eq('id', editing.id)
        : await supabase.from('wa_automation_rules').insert(payload);
      if (error) throw error;
      toast('success', editing ? 'Rule updated' : 'Rule created');
      setOpen(false);
      await rules.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(r: AutomationRule) {
    await supabase.from('wa_automation_rules').update({ enabled: !r.enabled }).eq('id', r.id);
    await rules.reload();
  }

  async function remove(r: AutomationRule) {
    await supabase.from('wa_automation_rules').delete().eq('id', r.id);
    toast('success', 'Rule deleted');
    await rules.reload();
  }

  function testRule() {
    const matched = (rules.data ?? []).find(
      (r) => r.enabled && matchesRule(r, tester.text)
    );
    setTester((t) => ({
      ...t,
      result: matched
        ? `✅ Matched "${matched.name}" → would reply: "${matched.response_text}"`
        : '❌ No keyword rule matched this message.',
    }));
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Automations</h1>
          <p className="text-ink-muted text-sm mt-1">Keyword replies, welcome flows & smart rules</p>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4" /> New rule</Button>
      </div>

      {/* Feature toggles overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
        {(Object.keys(FEATURE_LABELS) as FeatureKey[])
          .filter((k) => ['auto_reply', 'keyword_reply', 'welcome_message', 'ai_replies'].includes(k))
          .map((k) => (
            <Card key={k} className="!p-3.5">
              <div className="flex items-center gap-2.5">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${featureEnabled(k) ? 'bg-emerald/12 text-emerald-bright' : 'bg-surface3 text-ink-faint'}`}>
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold">{FEATURE_LABELS[k]}</p>
                  <p className={`text-[10px] ${featureEnabled(k) ? 'text-emerald-bright' : 'text-ink-faint'}`}>
                    {featureEnabled(k) ? 'Available' : 'Disabled by admin'}
                  </p>
                </div>
              </div>
            </Card>
          ))}
      </div>

      {/* Rule tester */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Sparkles className="h-5 w-5 text-emerald-bright" /> Rule tester</h2>
        <div className="flex gap-2 mt-3">
          <input
            className="input flex-1"
            placeholder='Type an incoming message e.g. "price?"'
            value={tester.text}
            onChange={(e) => setTester({ ...e.target.value && { text: e.target.value, result: '' } } as typeof tester)}
            onKeyDown={(e) => e.key === 'Enter' && testRule()}
          />
          <Button variant="ghost" onClick={testRule}>Test</Button>
        </div>
        {tester.result && <p className="text-sm mt-3 text-ink-muted">{tester.result}</p>}
      </Card>

      {/* Rules list */}
      {rules.loading ? (
        <PageLoader />
      ) : (rules.data ?? []).length === 0 ? (
        <div className="mt-5">
          <Empty
            icon={<Wrench className="h-6 w-6" />}
            title="No automation rules yet"
            description="Create keyword rules that instantly reply to customer messages — e.g. reply with pricing when someone sends 'price'."
            action={<Button onClick={openAdd}><Plus className="h-4 w-4" /> Create first rule</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-3 mt-5">
          {(rules.data ?? []).map((r) => (
            <Card key={r.id} className="!p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold">{r.name}</p>
                    <Badge tone="neutral">{r.rule_type}</Badge>
                    <Badge tone={r.enabled ? 'green' : 'red'}>{r.enabled ? 'active' : 'paused'}</Badge>
                  </div>
                  <p className="text-sm text-ink-muted mt-1.5 line-clamp-2">{r.response_text}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {(r.trigger_keywords || []).slice(0, 6).map((k) => (
                      <span key={k} className="chip bg-emerald/10 border border-emerald/20 text-emerald-bright !text-[10px]">#{k}</span>
                    ))}
                    <span className="text-[10px] text-ink-faint ml-1">
                      {r.match_type} · delay {r.delay_seconds}s · fired {r.trigger_count}× · {timeAgo(r.updated_at)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Toggle checked={r.enabled} onChange={() => toggleRule(r)} />
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(r)} className="text-xs text-emerald-bright hover:underline">Edit</button>
                    <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => remove(r)} confirmLabel="Sure?">
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </ConfirmButton>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit rule' : 'New automation rule'}>
        <div className="space-y-4">
          <Input label="Rule name" placeholder="e.g. Pricing question" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label="Rule type" value={form.rule_type} onChange={(e) => setForm({ ...form, rule_type: e.target.value as AutomationRule['rule_type'] })}>
            <option value="keyword">Keyword reply</option>
            <option value="auto">Auto reply (all messages)</option>
            <option value="welcome">Welcome message</option>
            <option value="follow_up">Follow-up</option>
          </Select>
          <Select label="Applies to account" value={form.account_id} onChange={(e) => setForm({ ...form, account_id: e.target.value })}>
            <option value="">All accounts</option>
            {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Input
            label="Trigger keywords"
            placeholder="price, cost, how much"
            value={form.keywords}
            onChange={(e) => setForm({ ...form, keywords: e.target.value })}
            hint="Comma separated"
          />
          <Select label="Match type" value={form.match_type} onChange={(e) => setForm({ ...form, match_type: e.target.value as AutomationRule['match_type'] })}>
            <option value="contains">Contains keyword</option>
            <option value="exact">Exact match</option>
            <option value="starts_with">Starts with</option>
            <option value="regex">Regex pattern</option>
            <option value="any">Any message</option>
          </Select>
          <Textarea label="Reply message" rows={3} placeholder="Our plans start at $29/mo. Want a demo?" value={form.response} onChange={(e) => setForm({ ...form, response: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Delay (seconds)" type="number" min={0} value={form.delay} onChange={(e) => setForm({ ...form, delay: Number(e.target.value) })} />
            <Input label="Priority" type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })} hint="Higher runs first" />
          </div>
          <Button className="w-full" loading={saving} onClick={save}>{editing ? 'Save rule' : 'Create rule'}</Button>
        </div>
      </Modal>
    </div>
  );
}
