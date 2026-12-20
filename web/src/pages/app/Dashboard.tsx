import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, Bot, BrainCircuit, Inbox, MessageSquare, Plus, UserPlus, Users, Wrench,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { Message, UserStats, WaAccount, WorkerStatus } from '../../lib/types';
import { fmtNum, jidToPhone, prettyJid, timeAgo } from '../../lib/format';
import { Badge, Card, Empty, PageLoader, Stat, StatusDot } from '../../ui';

export default function Dashboard() {
  const { user, profile, featureEnabled } = useAuth();
  const [worker, setWorker] = useState<WorkerStatus | null>(null);

  const stats = useAsync(async () => {
    const { data, error } = await supabase.rpc('wa_user_dashboard_stats');
    if (error) throw error;
    return data as UserStats;
  }, [user?.id]);

  const accounts = useAsync(async () => {
    const { data } = await supabase.from('wa_accounts').select('*').order('created_at', { ascending: false }).limit(4);
    return (data as WaAccount[]) ?? [];
  }, [user?.id]);

  const recent = useAsync(async () => {
    const { data } = await supabase
      .from('wa_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(12);
    return (data as Message[]) ?? [];
  }, [user?.id]);

  const refresh = useCallback(async () => {
    await Promise.all([stats.reload(), accounts.reload(), recent.reload()]);
    const { data: w } = await supabase.from('wa_worker_status').select('*').eq('id', 'main').maybeSingle();
    setWorker((w as WorkerStatus) ?? null);
  }, [stats, accounts, recent]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useRealtime('wa_messages', () => recent.reload());
  useRealtime('wa_accounts', () => accounts.reload());

  const s = stats.data;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="page">
      {/* Greeting */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">
            {greeting}, {profile?.full_name?.split(' ')[0] || 'there'} 👋
          </h1>
          <p className="text-ink-muted text-sm mt-1">
            Here's what your WhatsApp engine is doing today.
          </p>
        </div>
        <Link to="/app/accounts" className="btn-primary !py-2.5 !px-4 text-sm shrink-0">
          <Plus className="h-4 w-4" /> Connect
        </Link>
      </div>

      {/* Worker status banner */}
      <div className={`card p-3.5 flex items-center gap-3 mt-4 ${worker && worker.last_heartbeat && Date.now() - new Date(worker.last_heartbeat).getTime() < 90000 ? 'border-emerald/35' : 'border-warn/35'}`}>
        <StatusDot status={worker && worker.last_heartbeat && Date.now() - new Date(worker.last_heartbeat).getTime() < 90000 ? 'online' : 'offline'} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {worker && worker.last_heartbeat && Date.now() - new Date(worker.last_heartbeat).getTime() < 90000
              ? 'Automation engine online'
              : 'Automation engine offline'}
          </p>
          <p className="text-xs text-ink-faint truncate">
            {worker?.accounts_connected ?? 0} connected session(s) · heartbeat {timeAgo(worker?.last_heartbeat)}
          </p>
        </div>
        <Badge tone={worker?.status === 'online' ? 'green' : 'yellow'}>{worker?.status || 'unknown'}</Badge>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        <Stat icon={<MessageSquare className="h-5 w-5" />} label="Messages today" value={fmtNum(s?.messages_today)} sub={`${fmtNum(s?.messages_in)} in · ${fmtNum(s?.messages_out)} out`} loading={stats.loading} />
        <Stat icon={<Bot className="h-5 w-5" />} label="Accounts" value={fmtNum(s?.accounts)} sub={`${fmtNum(s?.accounts_connected)} connected`} tone="blue" loading={stats.loading} />
        <Stat icon={<Users className="h-5 w-5" />} label="Leads" value={fmtNum(s?.leads)} sub={`${fmtNum(s?.leads_new)} new`} tone="purple" loading={stats.loading} />
        <Stat icon={<BrainCircuit className="h-5 w-5" />} label="AI replies" value={fmtNum(s?.ai_replies)} sub={`${fmtNum(s?.automations)} automations`} tone="yellow" loading={stats.loading} />
      </div>

      {/* Quick actions */}
      <h2 className="section-title mt-7 mb-3">Quick actions</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <QuickAction to="/app/accounts" icon={<Bot className="h-5 w-5" />} label="WhatsApp accounts" />
        {featureEnabled('workflows') && <QuickAction to="/app/workflows" icon={<Wrench className="h-5 w-5" />} label="Automations" />}
        {featureEnabled('crm') && <QuickAction to="/app/leads" icon={<UserPlus className="h-5 w-5" />} label="Add lead" />}
        <QuickAction to="/app/inbox" icon={<Inbox className="h-5 w-5" />} label="Chat history" />
      </div>

      {/* Accounts snapshot */}
      <div className="flex items-center justify-between mt-7 mb-3">
        <h2 className="section-title">Your accounts</h2>
        <Link to="/app/accounts" className="text-xs text-emerald-bright font-semibold hover:underline flex items-center gap-1">
          View all <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {accounts.loading ? (
        <PageLoader />
      ) : (accounts.data ?? []).length === 0 ? (
        <Empty
          icon={<Bot className="h-6 w-6" />}
          title="No WhatsApp accounts yet"
          description="Connect your first account with a QR code or pairing code to start automating."
          action={<Link to="/app/accounts" className="btn-primary">Connect account</Link>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {(accounts.data ?? []).map((a) => (
            <Link key={a.id} to={`/app/accounts/${a.id}`} className="card card-hover p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-full bg-emerald/12 border border-emerald/25 flex items-center justify-center text-emerald-bright font-bold">
                    {a.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{a.name}</p>
                    <p className="text-xs text-ink-faint truncate">{a.phone_number ? `+${a.phone_number}` : 'Not linked yet'}</p>
                  </div>
                </div>
                <Badge tone={a.status === 'connected' ? 'green' : a.status === 'error' ? 'red' : 'neutral'}>
                  <StatusDot status={a.status} /> {a.status}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                <MiniMetric label="In" value={fmtNum(a.messages_in)} />
                <MiniMetric label="Out" value={fmtNum(a.messages_out)} />
                <MiniMetric label="Seen" value={timeAgo(a.last_seen)} />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Recent activity */}
      <h2 className="section-title mt-7 mb-3">Recent conversations</h2>
      {recent.loading ? (
        <PageLoader />
      ) : (recent.data ?? []).length === 0 ? (
        <Empty icon={<Inbox className="h-6 w-6" />} title="No messages yet" description="Incoming and outgoing messages will appear here in realtime." />
      ) : (
        <Card className="!p-0 overflow-hidden">
          {(recent.data ?? []).map((m) => (
            <div key={m.id} className="flex items-start gap-3 px-4 py-3 border-b border-line/60 last:border-0">
              <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${m.direction === 'in' ? 'bg-info/15 text-info' : 'bg-emerald/15 text-emerald-bright'}`}>
                {m.direction === 'in' ? 'IN' : 'OUT'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold truncate">{prettyJid(m.chat_jid)}</p>
                  <span className="text-[10px] text-ink-faint whitespace-nowrap">{timeAgo(m.created_at)}</span>
                </div>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  {m.text || `[${m.message_type}]`}
                  {m.is_automated && <span className="text-emerald-bright"> · automated</span>}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function QuickAction({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="card card-hover p-4 flex flex-col items-start gap-2.5">
      <div className="h-10 w-10 rounded-xl bg-emerald/12 border border-emerald/25 text-emerald-bright flex items-center justify-center">
        {icon}
      </div>
      <p className="text-sm font-semibold">{label}</p>
    </Link>
  );
}

function MiniMetric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface2 border border-line py-2">
      <p className="text-[10px] text-ink-faint uppercase tracking-wider">{label}</p>
      <p className="text-sm font-bold mt-0.5">{value}</p>
    </div>
  );
}
