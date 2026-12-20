import { useMemo } from 'react';
import { BarChart3, BrainCircuit, MessageSquare, TrendingUp, Zap } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync } from '../../lib/hooks';
import type { UserStats } from '../../lib/types';
import { fmtNum } from '../../lib/format';
import { BarChart, Card, LineChart, PageLoader, Stat } from '../../ui';

export default function Stats() {
  const { user, limits } = useAuth();

  const stats = useAsync(async () => {
    const { data, error } = await supabase.rpc('wa_user_dashboard_stats');
    if (error) throw error;
    return data as UserStats;
  }, [user?.id]);

  const daily = useAsync(async () => {
    const since = new Date(Date.now() - 13 * 86400_000).toISOString();
    const { data } = await supabase
      .from('wa_usage_events')
      .select('event_type, count, created_at')
      .gte('created_at', since);
    return data ?? [];
  }, [user?.id]);

  const byDay = useMemo(() => {
    const days: Array<{ label: string; value: number }> = [];
    const events = daily.data ?? [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      const total = events
        .filter((e) => String(e.created_at).slice(0, 10) === key)
        .reduce((acc, e) => acc + Number(e.count || 0), 0);
      days.push({ label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), value: total });
    }
    return days;
  }, [daily.data]);

  const byType = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of daily.data ?? []) {
      map.set(String(e.event_type), (map.get(String(e.event_type)) ?? 0) + Number(e.count || 0));
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [daily.data]);

  const s = stats.data;

  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">Usage Statistics</h1>
      <p className="text-ink-muted text-sm mt-1">Performance of your automation engine</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <Stat icon={<MessageSquare className="h-5 w-5" />} label="Total messages" value={fmtNum((s?.messages_in ?? 0) + (s?.messages_out ?? 0))} sub={`${fmtNum(s?.messages_today)} today`} loading={stats.loading} />
        <Stat icon={<BrainCircuit className="h-5 w-5" />} label="AI replies" value={fmtNum(s?.ai_replies)} tone="purple" loading={stats.loading} />
        <Stat icon={<Zap className="h-5 w-5" />} label="Automations fired" value={fmtNum(s?.automations)} tone="yellow" loading={stats.loading} />
        <Stat icon={<TrendingUp className="h-5 w-5" />} label="Leads captured" value={fmtNum(s?.leads)} tone="blue" loading={stats.loading} />
      </div>

      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><BarChart3 className="h-5 w-5 text-emerald-bright" /> Automation activity (14 days)</h2>
        <div className="mt-4">
          {daily.loading ? <PageLoader /> : <LineChart data={byDay} height={180} />}
        </div>
      </Card>

      <Card className="mt-5">
        <h2 className="section-title">By event type</h2>
        <div className="mt-4">
          {daily.loading ? <PageLoader /> : byType.length === 0 ? (
            <p className="text-sm text-ink-faint text-center py-6">No events recorded yet — connect an account and enable automations.</p>
          ) : (
            <BarChart data={byType.slice(0, 8)} height={160} />
          )}
        </div>
      </Card>

      <Card className="mt-5">
        <h2 className="section-title">Plan limits</h2>
        <div className="space-y-3 mt-4">
          <UsageBar label="WhatsApp accounts" used={s?.accounts ?? 0} max={limits?.max_accounts ?? 1} />
          <UsageBar label="AI replies / month" used={s?.ai_replies ?? 0} max={limits?.max_ai_replies_per_month ?? 100} />
          <UsageBar label="Leads" used={s?.leads ?? 0} max={limits?.max_leads ?? 100} />
          <UsageBar label="Workflows" used={s?.workflows ?? 0} max={limits?.max_workflows ?? 3} />
        </div>
      </Card>
    </div>
  );
}

function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(1, max)) * 100));
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-ink-muted">{label}</span>
        <span className="font-semibold">{used} / {max}</span>
      </div>
      <div className="h-2 rounded-full bg-surface3 mt-2 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${pct > 85 ? 'bg-danger' : pct > 60 ? 'bg-warn' : 'bg-emerald'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
