import { useState } from 'react';
import { BrainCircuit, KeyRound, Plus, Trash2 } from 'lucide-react';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { AiProvider } from '../../lib/types';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, Select, Toggle } from '../../ui';

const PROVIDER_MODELS: Record<string, string[]> = {
  gemini: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.5-flash'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
};

export default function AdminAI() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AiProvider | null>(null);
  const [form, setForm] = useState({ name: '', provider: 'gemini', model: 'gemini-2.0-flash', api_key: '', base_url: '', temperature: 0.7, max_tokens: 1024 });
  const [saving, setSaving] = useState(false);

  const providers = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token).from('wa_ai_providers').select('*').order('created_at');
    if (error) throw error;
    return (data as AiProvider[]) ?? [];
  }, []);

  function openAdd() {
    setEditing(null);
    setForm({ name: '', provider: 'gemini', model: 'gemini-2.0-flash', api_key: '', base_url: '', temperature: 0.7, max_tokens: 1024 });
    setOpen(true);
  }

  function openEdit(p: AiProvider) {
    setEditing(p);
    setForm({ name: p.name, provider: p.provider, model: p.model, api_key: p.api_key, base_url: p.base_url ?? '', temperature: Number(p.temperature), max_tokens: p.max_tokens });
    setOpen(true);
  }

  async function save() {
    const token = getAdminToken();
    if (!token) return;
    if (!form.name.trim() || !form.api_key.trim()) return toast('error', 'Name and API key are required');
    setSaving(true);
    try {
      const db = adminDb(token);
      const payload = {
        name: form.name.trim(),
        provider: form.provider,
        model: form.model,
        api_key: form.api_key.trim(),
        base_url: form.base_url.trim() || null,
        temperature: form.temperature,
        max_tokens: form.max_tokens,
      };
      const { error } = editing
        ? await db.from('wa_ai_providers').update(payload).eq('id', editing.id)
        : await db.from('wa_ai_providers').insert(payload);
      if (error) throw error;
      toast('success', editing ? 'Provider updated' : 'Provider added');
      setOpen(false);
      await providers.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(p: AiProvider) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_ai_providers').update({ enabled: !p.enabled }).eq('id', p.id);
    await providers.reload();
  }

  async function makeDefault(p: AiProvider) {
    const token = getAdminToken();
    if (!token) return;
    const db = adminDb(token);
    await db.from('wa_ai_providers').update({ is_default: false }).neq('id', '00000000-0000-0000-0000-000000000000');
    await db.from('wa_ai_providers').update({ is_default: true, enabled: true }).eq('id', p.id);
    toast('success', `"${p.name}" is now the default provider`);
    await providers.reload();
  }

  async function remove(p: AiProvider) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_ai_providers').delete().eq('id', p.id);
    toast('success', 'Provider deleted');
    await providers.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">AI API Management</h1>
          <p className="text-ink-muted text-sm mt-1">Gemini · OpenAI · DeepSeek — keys, models & defaults</p>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4" /> Add provider</Button>
      </div>

      {providers.loading ? (
        <PageLoader />
      ) : (providers.data ?? []).length === 0 ? (
        <div className="mt-6">
          <Empty
            icon={<BrainCircuit className="h-6 w-6" />}
            title="No AI providers configured"
            description="Add a Gemini, OpenAI or DeepSeek API key to power AI replies for your users."
            action={<Button onClick={openAdd}><Plus className="h-4 w-4" /> Add provider</Button>}
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3 mt-5">
          {(providers.data ?? []).map((p) => (
            <Card key={p.id} className="!p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold">{p.name}</p>
                    <Badge tone="green" className="capitalize">{p.provider}</Badge>
                    {p.is_default && <Badge tone="purple">default</Badge>}
                    {!p.enabled && <Badge tone="red">disabled</Badge>}
                  </div>
                  <p className="text-sm text-ink-muted mt-1.5 font-mono">{p.model}</p>
                  <p className="text-xs text-ink-faint mt-1 flex items-center gap-1.5">
                    <KeyRound className="h-3 w-3" /> {p.api_key.slice(0, 8)}…{p.api_key.slice(-4)}
                  </p>
                  <p className="text-[10px] text-ink-faint mt-1">temp {String(p.temperature)} · max tokens {p.max_tokens}</p>
                </div>
                <Toggle checked={p.enabled} onChange={() => toggle(p)} />
              </div>
              <div className="flex items-center gap-3 mt-3 pt-3 border-t border-line">
                <button onClick={() => openEdit(p)} className="text-xs text-emerald-bright font-semibold hover:underline">Edit</button>
                {!p.is_default && (
                  <button onClick={() => makeDefault(p)} className="text-xs text-ink-muted hover:text-ink">Set default</button>
                )}
                <ConfirmButton className="text-xs text-danger hover:underline ml-auto" onConfirm={() => remove(p)} confirmLabel="Delete?">
                  <Trash2 className="h-3.5 w-3.5 inline" /> Delete
                </ConfirmButton>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit AI provider' : 'Add AI provider'}>
        <div className="space-y-4">
          <Input label="Display name" placeholder="e.g. Production Gemini" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label="Provider" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value, model: PROVIDER_MODELS[e.target.value][0] })}>
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
            <option value="deepseek">DeepSeek</option>
          </Select>
          <Select label="Model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>
            {(PROVIDER_MODELS[form.provider] ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
          <Input label="API key" type="password" placeholder="sk-… / AIza…" value={form.api_key} onChange={(e) => setForm({ ...form, api_key: e.target.value })} hint="Stored server-side only — never exposed to users" />
          <Input label="Custom base URL (optional)" placeholder="https://api.deepseek.com" value={form.base_url} onChange={(e) => setForm({ ...form, base_url: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Temperature" type="number" step="0.1" min="0" max="2" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })} />
            <Input label="Max tokens" type="number" value={form.max_tokens} onChange={(e) => setForm({ ...form, max_tokens: Number(e.target.value) })} />
          </div>
          <Button className="w-full" loading={saving} onClick={save}>{editing ? 'Save provider' : 'Add provider'}</Button>
        </div>
      </Modal>
    </div>
  );
}
