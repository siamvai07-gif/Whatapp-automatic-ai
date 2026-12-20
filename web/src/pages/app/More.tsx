import { Link } from 'react-router-dom';
import {
  BarChart3, Bell, ChevronRight, Settings as SettingsIcon, ShieldCheck,
  User, Wrench, Workflow,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';

const ITEMS = [
  { to: '/app/automations', icon: Wrench, label: 'Automations', desc: 'Keyword replies, welcome messages & rules' },
  { to: '/app/workflows', icon: Workflow, label: 'Workflow builder', desc: 'Multi-step automated flows' },
  { to: '/app/stats', icon: BarChart3, label: 'Statistics', desc: 'Usage analytics & performance' },
  { to: '/app/settings', icon: SettingsIcon, label: 'Settings', desc: 'Profile, plan & notifications' },
];

export default function More() {
  const { profile } = useAuth();
  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">More</h1>

      <Link to="/app/settings" className="card card-hover p-4 flex items-center gap-3 mt-5">
        <div className="h-12 w-12 rounded-2xl bg-emerald/12 border border-emerald/25 flex items-center justify-center text-emerald-bright">
          <User className="h-6 w-6" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold truncate">{profile?.full_name || 'Your account'}</p>
          <p className="text-xs text-ink-faint truncate">{profile?.email}</p>
        </div>
        <span className="chip bg-emerald/12 border border-emerald/25 text-emerald-bright capitalize">{profile?.plan || 'free'}</span>
      </Link>

      <div className="grid gap-3 mt-5">
        {ITEMS.map((item) => (
          <Link key={item.to} to={item.to} className="card card-hover p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-surface2 border border-line flex items-center justify-center text-emerald-bright">
              <item.icon className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-sm">{item.label}</p>
              <p className="text-xs text-ink-faint">{item.desc}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-ink-faint" />
          </Link>
        ))}
      </div>

      <Link to="/app/settings" className="card card-hover p-4 flex items-center gap-3 mt-4">
        <div className="h-10 w-10 rounded-xl bg-surface2 border border-line flex items-center justify-center text-info">
          <Bell className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-sm">Notifications</p>
          <p className="text-xs text-ink-faint">System alerts & updates</p>
        </div>
        <ChevronRight className="h-4 w-4 text-ink-faint" />
      </Link>

      <div className="flex items-center gap-2 mt-6 text-xs text-ink-faint">
        <ShieldCheck className="h-4 w-4 text-emerald" /> SIAM WA AUTOMATION X · Production build
      </div>
    </div>
  );
}
