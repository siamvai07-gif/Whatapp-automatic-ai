import { useMemo, useState } from 'react';
import { Download, Search, Wrench } from 'lucide-react';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { AutomationRule, Workflow } from '../../lib/types';
import { downloadCsv, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, ConfirmButton, Empty, PageLoader, Tabs, Toggle } from '../../ui';

interface AdminRule extends AutomationRule {
  wa_profiles?: { email: string | null };
}

interface AdminWorkflow extends Workflow {
  wa_profiles?: { email: string | null };
}

export default function AdminRules() {
  const { toast } = useToast();
  const [tab, setTab] = useState('rules');
  const [search, setSearch] = useState('');

  const rules = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_automation_rules')
      .select('*, wa_profiles(email)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminRule[]) ?? [];
  }, []);

  const workflows = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_workflows')
      .select('*, wa_profiles(email)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data as unknown as AdminWorkflow[]) ?? [];
  }, []);

  const filteredRules = useMemo(() => {
    const list = rules.data ?? [];
    if (!search.trim()) return list;
    const s = search.toLowerCase();
    return list.filter((r) => r.name.toLowerCase().includes(s) || (r.wa_profiles?.email || '').toLowerCase().includes(s));
  }, [rules.data, search]);

  const filteredWorkflows = useMemo(() => {
    const list = workflows.data ?? [];
    if (!search.trim()) return list;
    const s = search.toLowerCase();
    return list.filter((w) => w.name.toLowerCase().includes(s) || (w.wa_profiles?.email || '').toLowerCase().includes(s));
  }, [workflows.data, search]);

  async function toggleRule(r: AdminRule) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_automation_rules').update({ enabled: !r.enabled }).eq('id', r.id);
    await rules.reload();
  }

  async function deleteRule(r: AdminRule) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_automation_rules').delete().eq('id', r.id);
    toast('success', 'Rule deleted');
    await rules.reload();
  }

  async function toggleWorkflow(w: AdminWorkflow) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_workflows').update({ enabled: !w.enabled }).eq('id', w.id);
    await workflows.reload();
  }

  async function deleteWorkflow(w: AdminWorkflow) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_workflows').delete().eq('id', w.id);
    toast('success', 'Workflow deleted');
    await workflows.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Automation Rules</h1>
          <p className="text-ink-muted text-sm mt-1">All keyword rules & workflows on the platform</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            downloadCsv(
              tab === 'rules' ? 'automation-rules.csv' : 'workflows.csv',
              (tab === 'rules' ? filteredRules : filteredWorkflows) as unknown as Record<string, unknown>[]
            )
          }
        >
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      <div className="mt-4">
        <Tabs
          tabs={[
            { id: 'rules', label: 'Keyword rules', count: (rules.data ?? []).length },
            { id: 'workflows', label: 'Workflows', count: (workflows.data ?? []).length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="relative mt-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
        <input className="input !pl-10" placeholder="Search by name or owner…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {tab === 'rules' ? (
        rules.loading ? (
          <PageLoader />
        ) : filteredRules.length === 0 ? (
          <div className="mt-5"><Empty icon={<Wrench className="h-6 w-6" />} title="No automation rules" description="Keyword rules created by users appear here." /></div>
        ) : (
          <div className="table-shell mt-5">
            <table className="data">
              <thead><tr><th>Rule</th><th>Owner</th><th>Trigger</th><th>Fired</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredRules.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-ink-faint truncate max-w-[220px]">{r.response_text}</p>
                    </td>
                    <td className="text-xs text-ink-muted">{r.wa_profiles?.email || '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1 max-w-[180px]">
                        {(r.trigger_keywords ?? []).slice(0, 3).map((k) => (
                          <span key={k} className="chip bg-emerald/10 border border-emerald/20 text-emerald-bright !text-[9px]">#{k}</span>
                        ))}
                      </div>
                    </td>
                    <td className="text-xs">{r.trigger_count}×</td>
                    <td><Toggle checked={r.enabled} onChange={() => toggleRule(r)} /></td>
                    <td>
                      <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => deleteRule(r)} confirmLabel="Delete?">Delete</ConfirmButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : workflows.loading ? (
        <PageLoader />
      ) : filteredWorkflows.length === 0 ? (
        <div className="mt-5"><Empty icon={<Wrench className="h-6 w-6" />} title="No workflows" /></div>
      ) : (
        <div className="table-shell mt-5">
          <table className="data">
            <thead><tr><th>Workflow</th><th>Owner</th><th>Trigger</th><th>Steps</th><th>Runs</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {filteredWorkflows.map((w) => (
                <tr key={w.id}>
                  <td>
                    <p className="font-semibold">{w.name}</p>
                    <p className="text-xs text-ink-faint">{w.description || '—'}</p>
                  </td>
                  <td className="text-xs text-ink-muted">{w.wa_profiles?.email || '—'}</td>
                  <td><Badge tone="neutral">{w.trigger_type}</Badge></td>
                  <td className="text-xs">{w.steps?.length ?? 0}</td>
                  <td className="text-xs">{w.runs}×</td>
                  <td><Toggle checked={w.enabled} onChange={() => toggleWorkflow(w)} /></td>
                  <td>
                    <ConfirmButton className="text-xs text-danger hover:underline" onConfirm={() => deleteWorkflow(w)} confirmLabel="Delete?">Delete</ConfirmButton>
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
