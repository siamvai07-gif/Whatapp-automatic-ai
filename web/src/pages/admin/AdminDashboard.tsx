import { useCallback, useEffect, useState } from 'react';
import {
  Activity, Bot, BrainCircuit, MessageSquare, Users, UsersRound, CreditCard, Wallet,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminDb, getAdminToken } from '../../lib/admin';
import type { AdminStats } from '../../lib/types';
import { fmtMoney, fmtNum, timeAgo } from '../../lib/format';
import { Badge, BarChart, Card, LineChart, PageLoader, Stat, StatusDot } from '../../ui';

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState<Array<{ label: string; value: number }>>([]);
  const [recent, setRecent] = useState<Array<{ id: string; message_type: string; text: string | null; created_at: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = getAdminToken();
      const dbx = token ? adminDb(token) : supabase;
      const [{ data: s }, { data: msgs }, { data: usage }] = await Promise.all([
        dbx.rpc('wa_admin_dashboard_stats'),
        dbx.from('wa_messages').select('id, message_type, text, created_at').order('created_at', { ascending: false }).limit(8),
        dbx.from('wa_usage_events').select('event_type, count, created_at').gte('created_at', new Date(Date.now() - 13 * 86400_000).toISOString()),
      ]);
      setStats(s as AdminStats);
      setRecent((msgs ?? []) as typeof recent);
      const days: Array<{ label: string; value: number }> = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const key = d.toISOString().slice(0, 10);
        const total = (usage ?? [])
          .filter((e) => String(e.created_at).slice(0, 10) === key)
          .reduce((acc, e) => acc + Number(e.count || 0), 0);
        days.push({ label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), value: total });
      }
      setDaily(days);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 45000);
    return () => clearInterval(t);
  }, [load]);

  if (loading && !stats) return <div className="page"><PageLoader label="Loading analytics…" /></div>;

  return (
    <div className="page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Admin Dashboard</h1>
          <p className="text-ink-muted text-sm mt-1">Platform-wide control & monitoring</p>
        </div>
        <Badge tone={stats?.worker_status === 'online' ? 'green' : 'yellow'}>
          <StatusDot status={stats?.worker_status || 'offline'} />
          Worker {stats?.worker_status} · {timeAgo(stats?.worker_heartbeat)}
        </Badge>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <Stat icon={<Users className="h-5 w-5" />} label="Total users" value={fmtNum(stats?.users)} sub={`${fmtNum(stats?.users_today)} joined today`} loading={loading} />
        <Stat icon={<Bot className="h-5 w-5" />} label="WA accounts" value={fmtNum(stats?.accounts)} sub={`${fmtNum(stats?.accounts_connected)} connected`} tone="blue" loading={loading} />
        <Stat icon={<MessageSquare className="h-5 w-5" />} label="Messages" value={fmtNum(stats?.messages)} sub={`${fmtNum(stats?.messages_today)} today`} tone="purple" loading={loading} />
        <Stat icon={<UsersRound className="h-5 w-5" />} label="Leads captured" value={fmtNum(stats?.leads)} tone="yellow" loading={loading} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
        <Stat icon={<BrainCircuit className="h-5 w-5" />} label="Automation rules" value={fmtNum(stats?.rules)} loading={loading} />
        <Stat icon={<Activity className="h-5 w-5" />} label="Workflows" value={fmtNum(stats?.workflows)} tone="blue" loading={loading} />
        <Stat icon={<CreditCard className="h-5 w-5" />} label="Active subs" value={fmtNum(stats?.subscriptions_active)} tone="purple" loading={loading} />
        <Stat icon={<Wallet className="h-5 w-5" />} label="MRR" value={fmtMoney(stats?.revenue ?? 0)} tone="green" loading={loading} />
      </div>

      <Card className="mt-5">
        <h2 className="section-title">Platform activity (14 days)</h2>
        <div className="mt-4">{daily.every((d) => d.value === 0) ? (
          <p className="text-sm text-ink-faint text-center py-8">No usage events yet — activity will chart here automatically.</p>
        ) : (
          <LineChart data={daily} height={190} />
        )}</div>
      </Card>

      <Card className="mt-5">
        <h2 className="section-title">Latest messages (live feed)</h2>
        <div className="mt-3">
          {recent.length === 0 ? (
            <p className="text-sm text-ink-faint text-center py-6">No messages yet.</p>
          ) : recent.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 py-2.5 border-b border-line/60 last:border-0">
              <p className="text-sm text-ink-muted truncate">{m.text || `[${m.message_type}]`}</p>
              <span className="text-[10px] text-ink-faint whitespace-nowrap">{timeAgo(m.created_at)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
