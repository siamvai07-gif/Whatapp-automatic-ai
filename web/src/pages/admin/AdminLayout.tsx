import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bot, Bell, Database, KeyRound, LayoutDashboard, LogOut,
  MessageCircle, Settings, ShieldCheck, Users, Wrench, CreditCard, UsersRound,
} from 'lucide-react';
import { adminDb, adminLogout, getAdminToken } from '../../lib/admin';
import type { AdminStats } from '../../lib/types';
import { cx, timeAgo } from '../../lib/format';
import { Badge, StatusDot } from '../../ui';
import { APP_NAME } from '../../config';

const NAV = [
  { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/admin/users', icon: Users, label: 'Users' },
  { to: '/admin/accounts', icon: Bot, label: 'WhatsApp Accounts' },
  { to: '/admin/ai', icon: KeyRound, label: 'AI APIs' },
  { to: '/admin/rules', icon: Wrench, label: 'Automation Rules' },
  { to: '/admin/leads', icon: UsersRound, label: 'Leads' },
  { to: '/admin/subscriptions', icon: CreditCard, label: 'Subscriptions' },
  { to: '/admin/notifications', icon: Bell, label: 'Notifications' },
  { to: '/admin/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/admin/database', icon: Database, label: 'Database' },
  { to: '/admin/settings', icon: Settings, label: 'System Settings' },
];

export default function AdminLayout() {
  const nav = useNavigate();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      const token = getAdminToken();
      if (!token) return;
      try {
        const { data, error } = await adminDb(token).rpc('wa_admin_dashboard_stats');
        if (!error && alive) setStats(data as AdminStats);
      } catch {
        /* ignore */
      }
    }
    load();
    const t = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  async function logout() {
    await adminLogout();
    nav('/admin');
  }

  const workerOnline = stats?.worker_heartbeat && Date.now() - new Date(stats.worker_heartbeat).getTime() < 90_000;

  return (
    <div className="min-h-screen bg-black">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-black/85 backdrop-blur-xl border-b border-line/60">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-emerald flex items-center justify-center shadow-glow">
              <ShieldCheck className="h-5 w-5 text-black" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm leading-none truncate">{APP_NAME}</p>
              <p className="text-[10px] text-emerald-bright font-semibold tracking-widest">ADMIN CONSOLE</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge tone={workerOnline ? 'green' : 'yellow'} className="hidden sm:inline-flex">
              <StatusDot status={workerOnline ? 'online' : 'offline'} />
              Worker {stats?.worker_status || 'unknown'} · {timeAgo(stats?.worker_heartbeat)}
            </Badge>
            <button
              onClick={logout}
              className="h-9 px-3 rounded-full bg-surface2 border border-line flex items-center gap-1.5 text-ink-muted hover:text-danger text-xs font-semibold"
            >
              <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>

        {/* Mobile horizontal nav */}
        <nav className="lg:hidden flex gap-1.5 overflow-x-auto px-4 pb-2.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border',
                  isActive
                    ? 'bg-emerald text-black border-emerald'
                    : 'bg-surface2 text-ink-muted border-line'
                )
              }
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="max-w-7xl mx-auto flex">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 py-6 px-3">
          <nav className="space-y-1 sticky top-20">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-emerald/12 text-emerald-bright border border-emerald/25'
                      : 'text-ink-muted hover:bg-surface2 hover:text-ink border border-transparent'
                  )
                }
              >
                <item.icon className="h-4.5 w-4.5 h-5 w-5" />
                {item.label}
              </NavLink>
            ))}
            <div className="card p-4 mt-6">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold">System</p>
              <div className="mt-2 space-y-1.5 text-xs text-ink-muted">
                <p className="flex justify-between"><span>Users</span><span className="text-ink font-semibold">{stats?.users ?? '—'}</span></p>
                <p className="flex justify-between"><span>WA accounts</span><span className="text-ink font-semibold">{stats?.accounts ?? '—'}</span></p>
                <p className="flex justify-between"><span>Messages</span><span className="text-ink font-semibold">{stats?.messages ?? '—'}</span></p>
              </div>
            </div>
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
