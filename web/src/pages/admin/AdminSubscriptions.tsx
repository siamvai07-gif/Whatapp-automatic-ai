import { useState } from 'react';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { Profile, Subscription } from '../../lib/types';
import { fmtDateTime, fmtMoney, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, Select, Textarea } from '../../ui';

interface AdminSub extends Subscription {
  wa_profiles?: { email: string | null; full_name: string | null };
}

export default function AdminSubscriptions() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ user_id: '', plan: 'pro', status: 'active', price: '29', currency: 'USD', days: '30', notes: '' });
  const [saving, setSaving] = useState(false);

  const subs = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_subscriptions')
      .select('*, wa_profiles(email, full_name)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminSub[]) ?? [];
  }, []);

  const users = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token).from('wa_profiles').select('id, email, full_name').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    return (data as Pick<Profile, 'id' | 'email' | 'full_name'>[]) ?? [];
  }, []);

  async function save() {
    const token = getAdminToken();
    if (!token) return;
    if (!form.user_id) return toast('error', 'Select a user');
    setSaving(true);
    try {
      const db = adminDb(token);
      const endsAt = new Date(Date.now() + Number(form.days || 30) * 86400_000).toISOString();
      const { error } = await db.from('wa_subscriptions').insert({
        user_id: form.user_id,
        plan: form.plan,
        status: form.status,
        price: Number(form.price || 0),
        currency: form.currency,
        ends_at: endsAt,
        notes: form.notes.trim() || null,
        created_by: 'admin',
      });
      if (error) throw error;
      // Sync plan onto profile
      await db.from('wa_profiles').update({ plan: form.plan }).eq('id', form.user_id);
      toast('success', 'Subscription created');
      setOpen(false);
      await subs.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(s: AdminSub, status: string) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_subscriptions').update({ status }).eq('id', s.id);
    await subs.reload();
  }

  async function remove(s: AdminSub) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_subscriptions').delete().eq('id', s.id);
    toast('success', 'Subscription removed');
    await subs.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Subscriptions</h1>
          <p className="text-ink-muted text-sm mt-1">Plans, billing status & renewals</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New</Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <Card><p className="text-xs text-ink-faint uppercase tracking-wider">Active</p><p className="text-2xl font-display font-extrabold mt-1">{(subs.data ?? []).filter((s) => s.status === 'active').length}</p></Card>
        <Card><p className="text-xs text-ink-faint uppercase tracking-wider">Trialing</p><p className="text-2xl font-display font-extrabold mt-1">{(subs.data ?? []).filter((s) => s.status === 'trialing').length}</p></Card>
        <Card><p className="text-xs text-ink-faint uppercase tracking-wider">Canceled</p><p className="text-2xl font-display font-extrabold mt-1">{(subs.data ?? []).filter((s) => s.status === 'canceled').length}</p></Card>
        <Card><p className="text-xs text-ink-faint uppercase tracking-wider">MRR</p><p className="text-2xl font-display font-extrabold mt-1">{fmtMoney((subs.data ?? []).filter((s) => s.status === 'active').reduce((a, s) => a + Number(s.price), 0))}</p></Card>
      </div>

      {subs.loading ? (
        <PageLoader />
      ) : (subs.data ?? []).length === 0 ? (
        <div className="mt-5"><Empty icon={<CreditCard className="h-6 w-6" />} title="No subscriptions" description="Create subscriptions to manage user plans." action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Create</Button>} /></div>
      ) : (
        <div className="table-shell mt-5">
          <table className="data">
            <thead><tr><th>User</th><th>Plan</th><th>Price</th><th>Period</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {(subs.data ?? []).map((s) => (
                <tr key={s.id}>
                  <td>
                    <p className="font-semibold">{s.wa_profiles?.full_name || '—'}</p>
                    <p className="text-xs text-ink-faint">{s.wa_profiles?.email}</p>
                  </td>
                  <td><Badge tone="green" className="capitalize">{s.plan}</Badge></td>
                  <td>{fmtMoney(s.price, s.currency)}</td>
                  <td className="text-xs text-ink-faint">{fmtDateTime(s.starts_at)} → {s.ends_at ? fmtDateTime(s.ends_at) : '—'}</td>
                  <td>
                    <select value={s.status} onChange={(e) => setStatus(s, e.target.value)} className="bg-transparent text-xs cursor-pointer focus:outline-none">
                      {['active', 'trialing', 'past_due', 'canceled', 'expired'].map((x) => <option key={x} value={x} className="bg-surface">{x}</option>)}
                    </select>
                  </td>
                  <td>
                    <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => remove(s)} confirmLabel="Delete?"><Trash2 className="h-3.5 w-3.5 inline" /></ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create subscription">
        <div className="space-y-4">
          <Select label="User" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
            <option value="">Select user…</option>
            {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email} ({u.email})</option>)}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Plan" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
              {['free', 'starter', 'pro', 'enterprise'].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {['active', 'trialing', 'past_due', 'canceled', 'expired'].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Price" type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <Select label="Currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              {['USD', 'EUR', 'GBP', 'BDT', 'INR'].map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Input label="Days" type="number" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
          </div>
          <Textarea label="Notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <Button className="w-full" loading={saving} onClick={save}>Create subscription</Button>
        </div>
      </Modal>
    </div>
  );
}
