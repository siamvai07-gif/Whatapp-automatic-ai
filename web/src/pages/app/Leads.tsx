import { useMemo, useState } from 'react';
import { Download, Filter, Phone, Plus, Search, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { Contact } from '../../lib/types';
import { downloadCsv, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Empty, Input, Modal, PageLoader, Select, Tabs, Textarea } from '../../ui';

const STATUSES = ['new', 'contacted', 'qualified', 'customer', 'lost'] as const;
const STATUS_TONE: Record<string, 'blue' | 'yellow' | 'purple' | 'green' | 'red'> = {
  new: 'blue',
  contacted: 'yellow',
  qualified: 'purple',
  customer: 'green',
  lost: 'red',
};

export default function Leads() {
  const { user, limits, featureEnabled } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', tags: '', notes: '', status: 'new' });
  const [saving, setSaving] = useState(false);

  const leads = useAsync(async () => {
    const { data } = await supabase.from('wa_contacts').select('*').order('created_at', { ascending: false }).limit(500);
    return (data as Contact[]) ?? [];
  }, [user?.id]);

  useRealtime('wa_contacts', () => leads.reload());

  const filtered = useMemo(() => {
    let list = leads.data ?? [];
    if (tab !== 'all') list = list.filter((l) => l.status === tab);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter(
        (l) =>
          (l.name || '').toLowerCase().includes(s) ||
          l.phone.includes(s) ||
          (l.email || '').toLowerCase().includes(s) ||
          l.tags.some((t) => t.toLowerCase().includes(s))
      );
    }
    return list;
  }, [leads.data, tab, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: (leads.data ?? []).length };
    for (const s of STATUSES) map[s] = (leads.data ?? []).filter((l) => l.status === s).length;
    return map;
  }, [leads.data]);

  function openAdd() {
    setForm({ name: '', phone: '', email: '', tags: '', notes: '', status: 'new' });
    setEditing(null);
    setAddOpen(true);
  }

  function openEdit(c: Contact) {
    setForm({
      name: c.name ?? '',
      phone: c.phone,
      email: c.email ?? '',
      tags: (c.tags || []).join(', '),
      notes: c.notes ?? '',
      status: c.status,
    });
    setEditing(c);
    setAddOpen(true);
  }

  async function save() {
    if (!user) return;
    if (!form.phone.trim()) return toast('error', 'Phone number is required');
    if (!editing && limits && (leads.data ?? []).length >= limits.max_leads) {
      return toast('error', `Your plan allows ${limits.max_leads} leads. Upgrade in Settings.`);
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim() || null,
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        notes: form.notes.trim() || null,
        status: form.status,
        user_id: user.id,
      };
      const { error } = editing
        ? await supabase.from('wa_contacts').update(payload).eq('id', editing.id)
        : await supabase.from('wa_contacts').insert({ ...payload, source: 'manual' });
      if (error) throw error;
      toast('success', editing ? 'Lead updated' : 'Lead added');
      setAddOpen(false);
      await leads.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(c: Contact, status: string) {
    await supabase.from('wa_contacts').update({ status }).eq('id', c.id);
    await leads.reload();
  }

  async function remove(c: Contact) {
    await supabase.from('wa_contacts').delete().eq('id', c.id);
    toast('success', 'Lead deleted');
    await leads.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Leads & CRM</h1>
          <p className="text-ink-muted text-sm mt-1">Captured contacts, pipeline & follow-ups</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => downloadCsv('leads.csv', (leads.data ?? []) as unknown as Record<string, unknown>[])}>
            <Download className="h-4 w-4" /> <span className="hidden sm:inline">Export</span>
          </Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4" /> Add</Button>
        </div>
      </div>

      <div className="mt-4">
        <Tabs
          tabs={[
            { id: 'all', label: 'All', count: counts.all },
            { id: 'new', label: 'New', count: counts.new },
            { id: 'contacted', label: 'Contacted', count: counts.contacted },
            { id: 'qualified', label: 'Qualified', count: counts.qualified },
            { id: 'customer', label: 'Customers', count: counts.customer },
            { id: 'lost', label: 'Lost', count: counts.lost },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="relative mt-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
        <input className="input !pl-10" placeholder="Search name, phone, email, tag…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {leads.loading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <div className="mt-5">
          <Empty
            icon={<UserPlus className="h-6 w-6" />}
            title="No leads found"
            description="Leads are captured automatically from chats (phone/email extraction) or you can add them manually."
            action={<Button onClick={openAdd}><Plus className="h-4 w-4" /> Add lead</Button>}
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-5">
          {filtered.map((c) => (
            <Card key={c.id} hover onClick={() => openEdit(c)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{c.name || 'Unnamed lead'}</p>
                  <p className="text-xs text-ink-muted truncate flex items-center gap-1.5 mt-1">
                    <Phone className="h-3 w-3" /> {c.phone}
                  </p>
                  {c.email && <p className="text-xs text-ink-faint truncate mt-0.5">{c.email}</p>}
                </div>
                <Badge tone={STATUS_TONE[c.status] ?? 'neutral'}>{c.status}</Badge>
              </div>
              {c.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {c.tags.slice(0, 4).map((t) => (
                    <span key={t} className="chip bg-surface3 border border-line text-ink-muted !text-[10px]">{t}</span>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between mt-3 pt-3 border-t border-line/60">
                <span className="text-[10px] text-ink-faint">{c.source} · {timeAgo(c.created_at)}</span>
                <select
                  value={c.status}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setStatus(c, e.target.value)}
                  className="bg-transparent text-[11px] text-ink-muted cursor-pointer focus:outline-none"
                >
                  {STATUSES.map((s) => <option key={s} value={s} className="bg-surface">{s}</option>)}
                </select>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={editing ? 'Edit lead' : 'Add lead'}>
        <div className="space-y-4">
          <Input label="Name" placeholder="Customer name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Phone *" placeholder="+8801XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Email" placeholder="customer@email.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Select label="Pipeline status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
          </Select>
          <Input label="Tags" placeholder="vip, hot-lead, dhaka" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} hint="Comma separated" />
          <Textarea label="Notes" rows={2} placeholder="Notes about this customer…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex gap-2">
            <Button className="flex-1" loading={saving} onClick={save}>{editing ? 'Save changes' : 'Add lead'}</Button>
            {editing && (
              <Button variant="danger" onClick={() => { remove(editing); setAddOpen(false); }}>Delete</Button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
