import { useEffect, useState } from 'react';
import { KeyRound, Save, Settings as SettingsIcon, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminDb, adminRotateKey, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { SystemSetting } from '../../lib/types';
import { fmtDateTime } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Input, PageLoader, Toggle } from '../../ui';

export default function AdminSettings() {
  const { toast } = useToast();
  const [general, setGeneral] = useState<Record<string, unknown> | null>(null);
  const [newKey, setNewKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);

  const settings = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token).from('wa_system_settings').select('*');
    if (error) throw error;
    return (data as SystemSetting[]) ?? [];
  }, []);

  useEffect(() => {
    const g = (settings.data ?? []).find((s) => s.key === 'general');
    if (g) setGeneral(g.value as Record<string, unknown>);
  }, [settings.data]);

  async function saveGeneral() {
    const token = getAdminToken();
    if (!token || !general) return;
    setSaving(true);
    try {
      const { error } = await adminDb(token).from('wa_system_settings').upsert({ key: 'general', value: general });
      if (error) throw error;
      toast('success', 'System settings saved');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function rotate() {
    const token = getAdminToken();
    if (!token) return;
    if (newKey.length < 6) return toast('error', 'New key must be at least 6 characters');
    setRotating(true);
    try {
      await adminRotateKey(token, newKey);
      toast('success', 'Master key rotated. Use the new key next time you log in.');
      setNewKey('');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Rotation failed');
    } finally {
      setRotating(false);
    }
  }

  if (settings.loading && !general) return <div className="page"><PageLoader /></div>;

  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">System Settings</h1>
      <p className="text-ink-muted text-sm mt-1">Platform configuration & security</p>

      {/* Security */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-bright" /> Security</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label className="label">Rotate master admin key</label>
            <div className="flex gap-2">
              <Input type="password" placeholder="New master key (min 6 chars)" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
              <Button variant="ghost" loading={rotating} onClick={rotate} className="shrink-0">
                <KeyRound className="h-4 w-4" /> Rotate
              </Button>
            </div>
            <p className="text-xs text-ink-faint mt-2">
              The key is stored as a SHA-256 hash server-side. Rotating it invalidates nothing — existing admin sessions stay valid until expiry (24h).
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface2 p-4 text-xs text-ink-muted space-y-1.5">
            <p>• Admin sessions: server-validated, 24-hour expiry, rate-limited login (max 20 failures / 15 min).</p>
            <p>• All tables protected by PostgreSQL Row Level Security.</p>
            <p>• SQL console statements run through a guarded SECURITY DEFINER function and are audit-logged.</p>
          </div>
        </div>
      </Card>

      {/* General */}
      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><SettingsIcon className="h-5 w-5 text-emerald-bright" /> General</h2>
        {general && (
          <div className="mt-4 space-y-4">
            <Input
              label="Site name"
              value={String(general.site_name ?? '')}
              onChange={(e) => setGeneral({ ...general, site_name: e.target.value })}
            />
            <div className="rounded-2xl border border-line bg-surface2 px-4 py-2">
              <Toggle
                checked={general.registration_enabled === true}
                onChange={(v) => setGeneral({ ...general, registration_enabled: v })}
                label="Registration enabled"
                description="Allow new users to sign up"
              />
              <Toggle
                checked={general.maintenance_mode === true}
                onChange={(v) => setGeneral({ ...general, maintenance_mode: v })}
                label="Maintenance mode"
                description="Show maintenance notice on the user panel"
              />
            </div>
            <Button onClick={saveGeneral} loading={saving}><Save className="h-4 w-4" /> Save settings</Button>
          </div>
        )}
      </Card>

      {/* Settings dump */}
      <Card className="mt-5">
        <h2 className="section-title">Configuration store</h2>
        <div className="mt-3 space-y-2">
          {(settings.data ?? []).map((s) => (
            <div key={s.key} className="rounded-xl border border-line bg-surface2 p-3.5">
              <div className="flex items-center justify-between">
                <Badge tone="green">{s.key}</Badge>
                <span className="text-[10px] text-ink-faint">{fmtDateTime(s.updated_at)}</span>
              </div>
              <pre className="text-[10px] text-ink-muted mt-2 overflow-x-auto">{JSON.stringify(s.value, null, 2)}</pre>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
