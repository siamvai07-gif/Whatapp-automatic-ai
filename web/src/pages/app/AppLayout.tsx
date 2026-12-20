import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell, Bot, ChartNoAxesCombined, Home, Inbox, LayoutGrid, LogOut,
  MessageCircle, MoreHorizontal, Settings, Users, Workflow, Wrench,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import type { Notification, WorkerStatus } from '../../lib/types';
import { cx, timeAgo } from '../../lib/format';
import { Badge, StatusDot } from '../../ui';
import { APP_NAME } from '../../config';

const NAV = [
  { to: '/app', icon: Home, label: 'Home', end: true },
  { to: '/app/accounts', icon: Bot, label: 'Accounts' },
  { to: '/app/inbox', icon: Inbox, label: 'Inbox' },
  { to: '/app/leads', icon: Users, label: 'Leads' },
  { to: '/app/more', icon: MoreHorizontal, label: 'More' },
];

const SIDENAV = [
  { to: '/app', icon: Home, label: 'Dashboard', end: true },
  { to: '/app/accounts', icon: Bot, label: 'WhatsApp Accounts' },
  { to: '/app/inbox', icon: Inbox, label: 'Chat History' },
  { to: '/app/leads', icon: Users, label: 'Leads & CRM' },
  { to: '/app/automations', icon: Wrench, label: 'Automations' },
  { to: '/app/workflows', icon: Workflow, label: 'Workflows' },
  { to: '/app/stats', icon: ChartNoAxesCombined, label: 'Statistics' },
  { to: '/app/settings', icon: Settings, label: 'Settings' },
];

export default function AppLayout() {
  const { profile, signOut, limits } = useAuth();
  const nav = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [worker, setWorker] = useState<WorkerStatus | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      const [{ data: n }, { data: w }] = await Promise.all([
        supabase.from('wa_notifications').select('*').order('created_at', { ascending: false }).limit(20),
        supabase.from('wa_worker_status').select('*').eq('id', 'main').maybeSingle(),
      ]);
      if (!alive) return;
      setNotifications((n as Notification[]) ?? []);
      setWorker((w as WorkerStatus) ?? null);
    }
    load();
    const channel = supabase
      .channel('layout-rt')
      .on('postgres_changes' as never, { event: '*', schema: 'public', table: 'wa_notifications' } as never, load)
      .on('postgres_changes' as never, { event: '*', schema: 'public', table: 'wa_worker_status' } as never, load)
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const unread = notifications.filter((n) => !n.read && (n.user_id || true)).length;
  const workerOnline = worker && worker.last_heartbeat && Date.now() - new Date(worker.last_heartbeat).getTime() < 90_000;

  async function markAllRead() {
    await supabase.from('wa_notifications').update({ read: true }).eq('read', false);
    setNotifications((ns) => ns.map((n) => ({ ...n, read: true })));
  }

  return (
    <div className="min-h-screen bg-black">
      {/* Top header */}
      <header className="sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-line/60">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <NavLink to="/app" className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-emerald flex items-center justify-center shadow-glow shrink-0">
              <MessageCircle className="h-4.5 w-4.5 text-black h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm leading-none truncate">
                {profile?.full_name || APP_NAME}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <StatusDot status={workerOnline ? 'online' : 'offline'} />
                <p className="text-[10px] text-ink-faint truncate">
                  {workerOnline ? 'Engine online' : 'Engine offline'}
                </p>
              </div>
            </div>
          </NavLink>

          <div className="flex items-center gap-2">
            <Badge tone="green" className="hidden sm:inline-flex capitalize">{profile?.plan || 'free'} plan</Badge>
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative h-9 w-9 rounded-full bg-surface2 border border-line flex items-center justify-center text-ink-muted hover:text-ink"
            >
              <Bell className="h-4.5 w-4.5 h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald text-black text-[10px] font-bold flex items-center justify-center">
                  {unread}
                </span>
              )}
            </button>
            <button
              onClick={async () => {
                await signOut();
                nav('/');
              }}
              className="h-9 w-9 rounded-full bg-surface2 border border-line flex items-center justify-center text-ink-muted hover:text-danger"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Notification dropdown */}
        {notifOpen && (
          <div className="absolute right-3 top-14 w-[92%] max-w-sm card shadow-pop animate-fadeUp z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <p className="font-semibold text-sm">Notifications</p>
              <button onClick={markAllRead} className="text-xs text-emerald-bright font-semibold hover:underline">
                Mark all read
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 && (
                <p className="text-sm text-ink-faint text-center py-8">No notifications yet</p>
              )}
              {notifications.map((n) => (
                <div key={n.id} className={cx('px-4 py-3 border-b border-line/60', !n.read && 'bg-emerald/5')}>
                  <div className="flex items-start justify-between gap-2">
                    <p className={cx('text-sm', !n.read ? 'font-semibold text-ink' : 'text-ink-muted')}>{n.title}</p>
                    <span className="text-[10px] text-ink-faint whitespace-nowrap">{timeAgo(n.created_at)}</span>
                  </div>
                  {n.body && <p className="text-xs text-ink-faint mt-1 leading-relaxed">{n.body}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      <div className="max-w-6xl mx-auto flex gap-6">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 py-6 px-3">
          <nav className="space-y-1 sticky top-20">
            {SIDENAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-emerald/12 text-emerald-bright border border-emerald/25'
                      : 'text-ink-muted hover:bg-surface2 hover:text-ink border border-transparent'
                  )
                }
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </NavLink>
            ))}

            {limits && (
              <div className="card p-4 mt-6">
                <p className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold">Plan usage</p>
                <p className="text-sm font-semibold mt-2 capitalize">{profile?.plan || 'free'} plan</p>
                <p className="text-xs text-ink-faint mt-1">
                  {limits.max_accounts} account{limits.max_accounts !== 1 ? 's' : ''} · {limits.max_ai_replies_per_month} AI replies/mo
                </p>
                <NavLink to="/app/settings" className="text-xs text-emerald-bright font-semibold hover:underline mt-2 inline-block">
                  Manage plan →
                </NavLink>
              </div>
            )}
          </nav>
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-black/90 backdrop-blur-xl border-t border-line safe-bottom">
        <div className="flex items-stretch justify-around px-2 py-1.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx('nav-item flex-1', isActive ? 'text-emerald-bright' : 'text-ink-faint')
              }
            >
              <item.icon className="h-5.5 w-5.5 h-6 w-6" />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
