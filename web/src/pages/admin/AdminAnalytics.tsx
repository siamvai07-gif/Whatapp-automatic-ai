import { useMemo } from 'react';
import { BarChart3, MessageSquare, TrendingUp, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import { fmtNum } from '../../lib/format';
import { BarChart, Card, LineChart, PageLoader, Stat } from '../../ui';

export default function AdminAnalytics() {
  const usage = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const since = new Date(Date.now() - 29 * 86400_000).toISOString();
    const [{ data: events }, { data: users }, { data: msgs }] = await Promise.all([
      adminDb(token).from('wa_usage_events').select('event_type, count, created_at').gte('created_at', since),
      adminDb(token).from('wa_profiles').select('created_at').gte('created_at', since),
      adminDb(token).from('wa_messages').select('direction, created_at').gte('created_at', since),
    ]);
    return { events: events ?? [], users: users ?? [], msgs: msgs ?? [] };
  }, []);

  const days = useMemo(() => {
    const data = usage.data;
    if (!data) return [];
    const out: Array<{ label: string; value: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      const ev = data.events.filter((e) => String(e.created_at).slice(0, 10) === key).reduce((a, e) => a + Number(e.count || 0), 0);
      out.push({ label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), value: ev });
    }
    return out;
  }, [usage.data]);

  const signups = useMemo(() => {
    const data = usage.data;
    if (!data) return [];
    const out: Array<{ label: string; value: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      out.push({ label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), value: data.users.filter((u) => String(u.created_at).slice(0, 10) === key).length });
    }
    return out;
  }, [usage.data]);

  const byType = useMemo(() => {
    const data = usage.data;
    if (!data) return [];
    const map = new Map<string, number>();
    for (const e of data.events) map.set(String(e.event_type), (map.get(String(e.event_type)) ?? 0) + Number(e.count || 0));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [usage.data]);

  const totals = useMemo(() => {
    const data = usage.data;
    if (!data) return { in: 0, out: 0, users: 0 };
    return {
      in: data.msgs.filter((m) => m.direction === 'in').length,
      out: data.msgs.filter((m) => m.direction === 'out').length,
      users: data.users.length,
    };
  }, [usage.data]);

  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">Analytics</h1>
      <p className="text-ink-muted text-sm mt-1">Platform growth & engagement — last 30 days</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <Stat icon={<Users className="h-5 w-5" />} label="New users" value={fmtNum(totals.users)} loading={usage.loading} />
        <Stat icon={<MessageSquare className="h-5 w-5" />} label="Inbound msgs" value={fmtNum(totals.in)} tone="blue" loading={usage.loading} />
        <Stat icon={<TrendingUp className="h-5 w-5" />} label="Outbound msgs" value={fmtNum(totals.out)} tone="purple" loading={usage.loading} />
        <Stat icon={<BarChart3 className="h-5 w-5" />} label="Events" value={fmtNum(byType.reduce((a, t) => a + t.value, 0))} tone="yellow" loading={usage.loading} />
      </div>

      <Card className="mt-5">
        <h2 className="section-title">Daily automation events</h2>
        <div className="mt-4">{usage.loading ? <PageLoader /> : <LineChart data={days} height={190} />}</div>
      </Card>

      <Card className="mt-5">
        <h2 className="section-title">Daily signups</h2>
        <div className="mt-4">{usage.loading ? <PageLoader /> : <BarChart data={signups} height={170} color="#60A5FA" />}</div>
      </Card>

      <Card className="mt-5">
        <h2 className="section-title">Events by type</h2>
        <div className="mt-4">
          {usage.loading ? <PageLoader /> : byType.length === 0 ? (
            <p className="text-sm text-ink-faint text-center py-6">No events recorded yet.</p>
          ) : (
            <BarChart data={byType.slice(0, 10)} height={170} />
          )}
        </div>
      </Card>
    </div>
  );
}
