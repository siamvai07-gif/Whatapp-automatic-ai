import { useMemo, useState } from 'react';
import { Bot, Download, PowerOff, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { WaAccount } from '../../lib/types';
import { downloadCsv, fmtNum, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, ConfirmButton, Empty, PageLoader, StatusDot, Tabs } from '../../ui';

interface AdminAccount extends WaAccount {
  wa_profiles?: { email: string | null; full_name: string | null };
}

export default function AdminAccounts() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');

  const accounts = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_accounts')
      .select('*, wa_profiles(email, full_name)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminAccount[]) ?? [];
  }, []);

  const filtered = useMemo(() => {
    let list = accounts.data ?? [];
    if (tab !== 'all') list = list.filter((a) => a.status === tab);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter(
        (a) => a.name.toLowerCase().includes(s) || (a.phone_number || '').includes(s) || (a.wa_profiles?.email || '').toLowerCase().includes(s)
      );
    }
    return list;
  }, [accounts.data, tab, search]);

  async function forceDisconnect(a: AdminAccount) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_jobs').insert({
      user_id: a.user_id,
      account_id: a.id,
      type: 'disconnect',
      payload: { forced: true },
    });
    toast('success', `Disconnect queued for ${a.name}`);
  }

  async function forceLogout(a: AdminAccount) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_jobs').insert({
      user_id: a.user_id,
      account_id: a.id,
      type: 'logout',
      payload: { forced: true },
    });
    toast('success', `Logout queued for ${a.name}`);
  }

  async function remove(a: AdminAccount) {
    const token = getAdminToken();
    if (!token) return;
    const { error } = await adminDb(token).from('wa_accounts').delete().eq('id', a.id);
    if (error) return toast('error', error.message);
    toast('success', 'Account deleted');
    await accounts.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">WhatsApp Accounts</h1>
          <p className="text-ink-muted text-sm mt-1">All connected sessions across the platform</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => downloadCsv('wa-accounts.csv', (accounts.data ?? []) as unknown as Record<string, unknown>[])}>
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      <div className="mt-4">
        <Tabs
          tabs={[
            { id: 'all', label: 'All', count: (accounts.data ?? []).length },
            { id: 'connected', label: 'Connected', count: (accounts.data ?? []).filter((a) => a.status === 'connected').length },
            { id: 'qr_pending', label: 'QR pending', count: (accounts.data ?? []).filter((a) => a.status === 'qr_pending').length },
            { id: 'disconnected', label: 'Disconnected', count: (accounts.data ?? []).filter((a) => a.status === 'disconnected').length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="relative mt-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
        <input className="input !pl-10" placeholder="Search account, number, owner…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {accounts.loading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <div className="mt-5"><Empty icon={<Bot className="h-6 w-6" />} title="No accounts" description="WhatsApp accounts created by users appear here." /></div>
      ) : (
        <div className="table-shell mt-5">
          <table className="data">
            <thead>
              <tr>
                <th>Account</th><th>Owner</th><th>Status</th><th>Messages</th><th>Last seen</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-xs text-ink-faint">{a.phone_number ? `+${a.phone_number}` : 'no number'}</p>
                  </td>
                  <td>
                    <p className="text-sm">{a.wa_profiles?.full_name || '—'}</p>
                    <p className="text-xs text-ink-faint">{a.wa_profiles?.email}</p>
                  </td>
                  <td><Badge tone={a.status === 'connected' ? 'green' : a.status === 'error' ? 'red' : 'neutral'}><StatusDot status={a.status} /> {a.status}</Badge></td>
                  <td className="text-xs text-ink-muted">{fmtNum(a.messages_in)} in / {fmtNum(a.messages_out)} out</td>
                  <td className="text-xs text-ink-faint">{timeAgo(a.last_seen)}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <ConfirmButton className="text-xs text-warn hover:underline" onConfirm={() => forceDisconnect(a)} confirmLabel="Sure?">
                        <PowerOff className="h-3.5 w-3.5 inline" /> Disconnect
                      </ConfirmButton>
                      <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => remove(a)} confirmLabel="Delete?">
                        <Trash2 className="h-3.5 w-3.5 inline" />
                      </ConfirmButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
