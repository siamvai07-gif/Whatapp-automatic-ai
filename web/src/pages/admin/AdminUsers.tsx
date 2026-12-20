import { useMemo, useState } from 'react';
import { Download, Search, ShieldCheck, UserCog } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { Profile, UserLimits } from '../../lib/types';
import { FEATURE_KEYS, FEATURE_LABELS, FeatureKey } from '../../lib/automation';
import { downloadCsv, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Empty, Input, Modal, PageLoader, Select, Tabs, Toggle } from '../../ui';

interface AdminUser extends Profile {
  wa_user_limits?: UserLimits;
}

export default function AdminUsers() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [limits, setLimits] = useState<UserLimits | null>(null);
  const [saving, setSaving] = useState(false);

  const users = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const db = adminDb(token);
    const { data, error } = await db
      .from('wa_profiles')
      .select('*, wa_user_limits(*)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminUser[]) ?? [];
  }, []);

  const filtered = useMemo(() => {
    let list = users.data ?? [];
    if (tab !== 'all') list = list.filter((u) => u.status === tab);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter((u) => (u.email || '').toLowerCase().includes(s) || (u.full_name || '').toLowerCase().includes(s));
    }
    return list;
  }, [users.data, tab, search]);

  function openEdit(u: AdminUser) {
    setEditing(u);
    setLimits(u.wa_user_limits ?? null);
  }

  async function saveUser() {
    if (!editing) return;
    setSaving(true);
    try {
      const token = getAdminToken();
      if (!token) throw new Error('Not authenticated');
      const db = adminDb(token);
      const { error: e1 } = await db
        .from('wa_profiles')
        .update({ status: editing.status, plan: editing.plan, role: editing.role, full_name: editing.full_name })
        .eq('id', editing.id);
      if (e1) throw e1;
      if (limits) {
        const { error: e2 } = await db.from('wa_user_limits').update(limits).eq('user_id', editing.id);
        if (e2) throw e2;
      }
      toast('success', 'User updated');
      setEditing(null);
      await users.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Users</h1>
          <p className="text-ink-muted text-sm mt-1">Full control over accounts, limits & feature access</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => downloadCsv('users.csv', (users.data ?? []) as unknown as Record<string, unknown>[])}>
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      <div className="mt-4">
        <Tabs
          tabs={[
            { id: 'all', label: 'All', count: (users.data ?? []).length },
            { id: 'active', label: 'Active', count: (users.data ?? []).filter((u) => u.status === 'active').length },
            { id: 'suspended', label: 'Suspended', count: (users.data ?? []).filter((u) => u.status === 'suspended').length },
            { id: 'banned', label: 'Banned', count: (users.data ?? []).filter((u) => u.status === 'banned').length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="relative mt-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
        <input className="input !pl-10" placeholder="Search users…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {users.loading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <div className="mt-5"><Empty icon={<UserCog className="h-6 w-6" />} title="No users found" description="Registered users will appear here instantly." /></div>
      ) : (
        <div className="table-shell mt-5">
          <table className="data">
            <thead>
              <tr>
                <th>User</th><th>Plan</th><th>Status</th><th>Accounts</th><th>Joined</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <p className="font-semibold">{u.full_name || '—'}</p>
                    <p className="text-xs text-ink-faint">{u.email}</p>
                  </td>
                  <td><Badge tone="green" className="capitalize">{u.plan}</Badge></td>
                  <td>
                    <Badge tone={u.status === 'active' ? 'green' : u.status === 'suspended' ? 'yellow' : 'red'}>{u.status}</Badge>
                  </td>
                  <td className="text-ink-muted">{u.wa_user_limits?.max_accounts ?? 1}</td>
                  <td className="text-ink-faint text-xs">{timeAgo(u.created_at)}</td>
                  <td>
                    <button onClick={() => openEdit(u)} className="text-emerald-bright text-xs font-semibold hover:underline">
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* User management modal */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Manage user" wide>
        {editing && (
          <div className="space-y-5">
            <div>
              <p className="font-semibold">{editing.full_name}</p>
              <p className="text-xs text-ink-faint">{editing.email} · joined {timeAgo(editing.created_at)}</p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Select label="Status" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as Profile['status'] })}>
                <option value="active">active</option>
                <option value="suspended">suspended</option>
                <option value="banned">banned</option>
              </Select>
              <Select label="Plan" value={editing.plan} onChange={(e) => setEditing({ ...editing, plan: e.target.value as Profile['plan'] })}>
                <option value="free">free</option>
                <option value="starter">starter</option>
                <option value="pro">pro</option>
                <option value="enterprise">enterprise</option>
              </Select>
              <Select label="Role" value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value as Profile['role'] })}>
                <option value="user">user</option>
                <option value="admin">admin</option>
              </Select>
            </div>

            {limits && (
              <>
                <div>
                  <p className="label">Limits</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <Input label="Max accounts" type="number" value={limits.max_accounts} onChange={(e) => setLimits({ ...limits, max_accounts: Number(e.target.value) })} />
                    <Input label="Msgs / month" type="number" value={limits.max_messages_per_month} onChange={(e) => setLimits({ ...limits, max_messages_per_month: Number(e.target.value) })} />
                    <Input label="AI replies / month" type="number" value={limits.max_ai_replies_per_month} onChange={(e) => setLimits({ ...limits, max_ai_replies_per_month: Number(e.target.value) })} />
                    <Input label="Max leads" type="number" value={limits.max_leads} onChange={(e) => setLimits({ ...limits, max_leads: Number(e.target.value) })} />
                    <Input label="Max workflows" type="number" value={limits.max_workflows} onChange={(e) => setLimits({ ...limits, max_workflows: Number(e.target.value) })} />
                  </div>
                </div>

                <div>
                  <p className="label flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Feature permissions</p>
                  <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 rounded-2xl border border-line bg-surface2 p-4">
                    {FEATURE_KEYS.map((k: FeatureKey) => (
                      <Toggle
                        key={k}
                        checked={limits.features?.[k] !== false}
                        onChange={(v) =>
                          setLimits({ ...limits, features: { ...(limits.features || {}), [k]: v } })
                        }
                        label={FEATURE_LABELS[k]}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            <Button className="w-full" loading={saving} onClick={saveUser}>Save changes</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
