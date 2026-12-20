import { useState } from 'react';
import { Plus, Play, Trash2, Workflow as WorkflowIcon } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { Workflow, WorkflowStep } from '../../lib/types';
import { timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, Select, Textarea, Toggle } from '../../ui';

const STEP_TYPES = [
  { type: 'send_message', label: 'Send message', fields: ['text'] },
  { type: 'add_tag', label: 'Add tag to lead', fields: ['tag'] },
  { type: 'set_status', label: 'Set lead status', fields: ['status'] },
  { type: 'create_follow_up', label: 'Create follow-up', fields: ['days', 'text'] },
  { type: 'ai_reply', label: 'Generate AI reply', fields: ['prompt'] },
] as const;

export default function Workflows() {
  const { user, limits, featureEnabled } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Workflow | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    account_id: '',
    trigger_type: 'keyword' as Workflow['trigger_type'],
    keywords: '',
  });
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [saving, setSaving] = useState(false);

  const workflows = useAsync(async () => {
    const { data } = await supabase.from('wa_workflows').select('*').order('created_at', { ascending: false });
    return (data as Workflow[]) ?? [];
  }, [user?.id]);

  const accounts = useAsync(async () => {
    const { data } = await supabase.from('wa_accounts').select('id, name').order('created_at');
    return (data as { id: string; name: string }[]) ?? [];
  }, [user?.id]);

  useRealtime('wa_workflows', () => workflows.reload());

  function openAdd() {
    setEditing(null);
    setForm({ name: '', description: '', account_id: '', trigger_type: 'keyword', keywords: '' });
    setSteps([{ type: 'send_message', config: { text: '' } }]);
    setOpen(true);
  }

  function openEdit(w: Workflow) {
    setEditing(w);
    setForm({
      name: w.name,
      description: w.description ?? '',
      account_id: w.account_id ?? '',
      trigger_type: w.trigger_type,
      keywords: (w.trigger_keywords || []).join(', '),
    });
    setSteps(w.steps?.length ? w.steps : [{ type: 'send_message', config: { text: '' } }]);
    setOpen(true);
  }

  function updateStep(i: number, patch: Partial<WorkflowStep>) {
    setSteps((s) => s.map((st, idx) => (idx === i ? { ...st, ...patch } : st)));
  }

  async function save() {
    if (!user) return;
    if (!form.name.trim()) return toast('error', 'Workflow name is required');
    const limit = limits?.max_workflows ?? 3;
    if (!editing && (workflows.data ?? []).length >= limit) {
      return toast('error', `Your plan allows ${limit} workflows. Upgrade in Settings.`);
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        account_id: form.account_id || null,
        trigger_type: form.trigger_type,
        trigger_keywords: form.keywords.split(',').map((k) => k.trim()).filter(Boolean),
        steps,
        user_id: user.id,
      };
      const { error } = editing
        ? await supabase.from('wa_workflows').update(payload).eq('id', editing.id)
        : await supabase.from('wa_workflows').insert(payload);
      if (error) throw error;
      toast('success', editing ? 'Workflow updated' : 'Workflow created');
      setOpen(false);
      await workflows.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(w: Workflow) {
    await supabase.from('wa_workflows').update({ enabled: !w.enabled }).eq('id', w.id);
    await workflows.reload();
  }

  async function runNow(w: Workflow) {
    if (!user) return;
    await supabase.from('wa_jobs').insert({
      user_id: user.id,
      account_id: w.account_id,
      type: 'run_workflow',
      payload: { workflow_id: w.id },
    });
    toast('success', 'Workflow queued');
  }

  async function remove(w: Workflow) {
    await supabase.from('wa_workflows').delete().eq('id', w.id);
    toast('success', 'Workflow deleted');
    await workflows.reload();
  }

  if (featureEnabled('workflows') === false) {
    return (
      <div className="page">
        <Empty icon={<WorkflowIcon className="h-6 w-6" />} title="Workflows disabled" description="The workflow builder has been disabled for your account by the administrator." />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Workflow Builder</h1>
          <p className="text-ink-muted text-sm mt-1">Chain triggers into automated actions</p>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4" /> New</Button>
      </div>

      {workflows.loading ? (
        <PageLoader />
      ) : (workflows.data ?? []).length === 0 ? (
        <div className="mt-6">
          <Empty
            icon={<WorkflowIcon className="h-6 w-6" />}
            title="Build your first workflow"
            description='Example: when a message contains "order" → add tag "buyer" → send confirmation → create follow-up tomorrow.'
            action={<Button onClick={openAdd}><Plus className="h-4 w-4" /> Create workflow</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-3 mt-5">
          {(workflows.data ?? []).map((w) => (
            <Card key={w.id} className="!p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold">{w.name}</p>
                    <Badge tone="neutral">trigger: {w.trigger_type}</Badge>
                    <Badge tone={w.enabled ? 'green' : 'red'}>{w.enabled ? 'active' : 'paused'}</Badge>
                  </div>
                  {w.description && <p className="text-sm text-ink-muted mt-1">{w.description}</p>}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {(w.trigger_keywords || []).slice(0, 5).map((k) => (
                      <span key={k} className="chip bg-emerald/10 border border-emerald/20 text-emerald-bright !text-[10px]">#{k}</span>
                    ))}
                    <span className="text-[10px] text-ink-faint ml-1">
                      {w.steps?.length || 0} step(s) · ran {w.runs}× · {timeAgo(w.last_run_at)}
                    </span>
                  </div>
                  {/* steps preview */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {(w.steps || []).map((s, i) => (
                      <span key={i} className="chip bg-surface3 border border-line text-ink-muted !text-[10px]">
                        {i + 1}. {STEP_TYPES.find((t) => t.type === s.type)?.label ?? s.type}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <Toggle checked={w.enabled} onChange={() => toggle(w)} />
                  <div className="flex gap-2">
                    <button onClick={() => runNow(w)} className="text-emerald-bright" title="Run now"><Play className="h-4 w-4" /></button>
                    <button onClick={() => openEdit(w)} className="text-xs text-emerald-bright hover:underline">Edit</button>
                    <ConfirmButton className="text-danger" onConfirm={() => remove(w)} confirmLabel="Sure?">
                      <Trash2 className="h-4 w-4" />
                    </ConfirmButton>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit workflow' : 'New workflow'} wide>
        <div className="space-y-4">
          <Input label="Name" placeholder="e.g. Order intake" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Description" placeholder="What does this workflow do?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Trigger" value={form.trigger_type} onChange={(e) => setForm({ ...form, trigger_type: e.target.value as Workflow['trigger_type'] })}>
              <option value="keyword">On keyword</option>
              <option value="message">On any message</option>
              <option value="new_chat">On new chat</option>
              <option value="manual">Manual run</option>
            </Select>
            <Select label="Account" value={form.account_id} onChange={(e) => setForm({ ...form, account_id: e.target.value })}>
              <option value="">All accounts</option>
              {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </div>
          {form.trigger_type === 'keyword' && (
            <Input label="Trigger keywords" placeholder="order, buy, book" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} hint="Comma separated" />
          )}

          {/* Steps editor */}
          <div>
            <div className="flex items-center justify-between">
              <label className="label !mb-0">Steps</label>
              <button
                type="button"
                className="text-xs text-emerald-bright font-semibold hover:underline"
                onClick={() => setSteps((s) => [...s, { type: 'send_message', config: { text: '' } }])}
              >
                + Add step
              </button>
            </div>
            <div className="space-y-3 mt-2">
              {steps.map((step, i) => (
                <div key={i} className="rounded-xl border border-line bg-surface2 p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-emerald/15 text-emerald-bright text-xs font-bold flex items-center justify-center">{i + 1}</span>
                    <Select
                      className="flex-1"
                      value={step.type}
                      onChange={(e) => updateStep(i, { type: e.target.value as WorkflowStep['type'], config: {} })}
                    >
                      {STEP_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
                    </Select>
                    <button
                      type="button"
                      onClick={() => setSteps((s) => s.filter((_, idx) => idx !== i))}
                      className="text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2 mt-2">
                    {(STEP_TYPES.find((t) => t.type === step.type)?.fields ?? []).map((f) => (
                      f === 'text' || f === 'prompt' ? (
                        <Textarea
                          key={f}
                          rows={2}
                          placeholder={f === 'text' ? 'Message to send…' : 'AI prompt (optional)'}
                          value={String(step.config[f] ?? '')}
                          onChange={(e) => updateStep(i, { config: { ...step.config, [f]: e.target.value } })}
                        />
                      ) : (
                        <Input
                          key={f}
                          placeholder={f === 'tag' ? 'tag name' : f === 'days' ? 'days until follow-up' : 'value'}
                          value={String(step.config[f] ?? '')}
                          onChange={(e) => updateStep(i, { config: { ...step.config, [f]: e.target.value } })}
                        />
                      )
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button className="w-full" loading={saving} onClick={save}>{editing ? 'Save workflow' : 'Create workflow'}</Button>
        </div>
      </Modal>
    </div>
  );
}
