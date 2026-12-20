import { useEffect, useState } from 'react';
import { Bell, CreditCard, LogOut, ShieldCheck, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { Notification, Subscription } from '../../lib/types';
import { fmtDateTime, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Input, PageLoader, Stat } from '../../ui';

export default function Settings() {
  const { user, profile, limits, refreshProfile, signOut } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');

  useEffect(() => {
    setName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
  }, [profile]);

  const subs = useAsync(async () => {
    const { data } = await supabase.from('wa_subscriptions').select('*').order('created_at', { ascending: false }).limit(10);
    return (data as Subscription[]) ?? [];
  }, [user?.id]);

  const notifs = useAsync(async () => {
    const { data } = await supabase.from('wa_notifications').select('*').order('created_at', { ascending: false }).limit(20);
    return (data as Notification[]) ?? [];
  }, [user?.id]);

  useRealtime('wa_notifications', () => notifs.reload());

  async function saveProfile() {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from('wa_profiles')
      .update({ full_name: name.trim() || null, phone: phone.trim() || null })
      .eq('id', user.id);
    setSaving(false);
    if (error) return toast('error', error.message);
    toast('success', 'Profile updated');
    await refreshProfile();
  }

  async function changePassword() {
    if (newPw.length < 6) return toast('error', 'Password must be at least 6 characters');
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) return toast('error', error.message);
    toast('success', 'Password changed');
    setPwOpen(false);
    setNewPw('');
  }

  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">Settings</h1>
      <p className="text-ink-muted text-sm mt-1">Account, plan & notifications</p>

      {/* Profile */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><User className="h-5 w-5 text-emerald-bright" /> Profile</h2>
        <div className="space-y-4 mt-4">
          <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+880…" />
          <Input label="Email" value={profile?.email ?? user?.email ?? ''} disabled hint="Email cannot be changed" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={saveProfile} loading={saving}>Save profile</Button>
            <Button variant="ghost" onClick={() => setPwOpen((v) => !v)}>Change password</Button>
            <Button variant="danger" onClick={async () => { await signOut(); nav('/'); }}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
          {pwOpen && (
            <div className="flex gap-2 items-end">
              <Input label="New password" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
              <Button onClick={changePassword}>Update</Button>
            </div>
          )}
        </div>
      </Card>

      {/* Plan */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><CreditCard className="h-5 w-5 text-emerald-bright" /> Plan & usage</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <Stat label="Current plan" value={<span className="capitalize">{profile?.plan || 'free'}</span>} tone="green" />
          <Stat label="Accounts limit" value={limits?.max_accounts ?? 1} tone="blue" />
          <Stat label="AI replies / mo" value={limits?.max_ai_replies_per_month ?? 100} tone="purple" />
          <Stat label="Leads limit" value={limits?.max_leads ?? 100} tone="yellow" />
        </div>
        <div className="mt-4 rounded-xl border border-line bg-surface2 p-4">
          <p className="text-sm text-ink-muted">
            Need higher limits or more features? Contact the administrator to upgrade your subscription —
            plans and feature access are managed from the admin panel.
          </p>
        </div>
      </Card>

      {/* Subscriptions */}
      <Card className="mt-5">
        <h2 className="section-title">Subscription history</h2>
        {subs.loading ? (
          <PageLoader />
        ) : (subs.data ?? []).length === 0 ? (
          <p className="text-sm text-ink-faint mt-3">No subscription records yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {(subs.data ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-line bg-surface2 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold capitalize">{s.plan} · {s.status}</p>
                  <p className="text-xs text-ink-faint">{fmtDateTime(s.starts_at)} → {s.ends_at ? fmtDateTime(s.ends_at) : 'ongoing'}</p>
                </div>
                <Badge tone={s.status === 'active' ? 'green' : s.status === 'canceled' ? 'red' : 'yellow'}>{s.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Notifications */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Bell className="h-5 w-5 text-emerald-bright" /> Notifications</h2>
        <div className="mt-3 space-y-2 max-h-80 overflow-y-auto">
          {(notifs.data ?? []).length === 0 && <p className="text-sm text-ink-faint">No notifications.</p>}
          {(notifs.data ?? []).map((n) => (
            <div key={n.id} className="rounded-xl border border-line bg-surface2 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{n.title}</p>
                <span className="text-[10px] text-ink-faint">{timeAgo(n.created_at)}</span>
              </div>
              {n.body && <p className="text-xs text-ink-muted mt-1">{n.body}</p>}
            </div>
          ))}
        </div>
      </Card>

      <div className="flex items-center gap-2 mt-6 text-xs text-ink-faint">
        <ShieldCheck className="h-4 w-4 text-emerald" />
        Sessions secured by Supabase Auth · Row Level Security enabled on every table
      </div>
    </div>
  );
}
