import { useMemo, useState } from 'react';
import { Download, Search, UsersRound } from 'lucide-react';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { Contact } from '../../lib/types';
import { downloadCsv, timeAgo } from '../../lib/format';
import { Badge, Button, ConfirmButton, Empty, PageLoader, Tabs } from '../../ui';
import { useToast } from '../../lib/toast';

interface AdminContact extends Contact {
  wa_profiles?: { email: string | null };
}

export default function AdminLeads() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');

  const leads = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_contacts')
      .select('*, wa_profiles(email)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminContact[]) ?? [];
  }, []);

  const filtered = useMemo(() => {
    let list = leads.data ?? [];
    if (tab !== 'all') list = list.filter((l) => l.status === tab);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter((l) => (l.name || '').toLowerCase().includes(s) || l.phone.includes(s) || (l.wa_profiles?.email || '').toLowerCase().includes(s));
    }
    return list;
  }, [leads.data, tab, search]);

  async function remove(l: AdminContact) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_contacts').delete().eq('id', l.id);
    toast('success', 'Lead deleted');
    await leads.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Leads</h1>
          <p className="text-ink-muted text-sm mt-1">Every captured lead across the platform</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => downloadCsv('all-leads.csv', filtered as unknown as Record<string, unknown>[])}>
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      <div className="mt-4">
        <Tabs
          tabs={[
            { id: 'all', label: 'All', count: (leads.data ?? []).length },
            { id: 'new', label: 'New', count: (leads.data ?? []).filter((l) => l.status === 'new').length },
            { id: 'customer', label: 'Customers', count: (leads.data ?? []).filter((l) => l.status === 'customer').length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="relative mt-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
        <input className="input !pl-10" placeholder="Search leads…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {leads.loading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <div className="mt-5"><Empty icon={<UsersRound className="h-6 w-6" />} title="No leads" description="Leads extracted by the automation engine appear here." /></div>
      ) : (
        <div className="table-shell mt-5">
          <table className="data">
            <thead><tr><th>Lead</th><th>Owner</th><th>Source</th><th>Status</th><th>Tags</th><th>Captured</th><th></th></tr></thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td>
                    <p className="font-semibold">{l.name || 'Unnamed'}</p>
                    <p className="text-xs text-ink-faint">{l.phone} {l.email ? `· ${l.email}` : ''}</p>
                  </td>
                  <td className="text-xs text-ink-muted">{l.wa_profiles?.email || '—'}</td>
                  <td><Badge tone="neutral">{l.source}</Badge></td>
                  <td><Badge tone={l.status === 'customer' ? 'green' : l.status === 'lost' ? 'red' : 'blue'}>{l.status}</Badge></td>
                  <td>
                    <div className="flex flex-wrap gap-1 max-w-[160px]">
                      {(l.tags ?? []).slice(0, 3).map((t) => (
                        <span key={t} className="chip bg-surface3 border border-line text-ink-muted !text-[9px]">{t}</span>
                      ))}
                    </div>
                  </td>
                  <td className="text-xs text-ink-faint">{timeAgo(l.created_at)}</td>
                  <td>
                    <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => remove(l)} confirmLabel="Delete?">Delete</ConfirmButton>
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
