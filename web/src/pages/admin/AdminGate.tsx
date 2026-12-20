import { useEffect, useState } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { adminLogin, adminValidate, getAdminToken, setAdminToken } from '../../lib/admin';
import { useToast } from '../../lib/toast';
import { Button, Input, Spinner } from '../../ui';
import { APP_NAME } from '../../config';

export default function AdminGate() {
  const [token, setToken] = useState<string | null>(getAdminToken());
  const [checking, setChecking] = useState(!!getAdminToken());
  const [key, setKey] = useState('');
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const nav = useNavigate();

  useEffect(() => {
    const t = getAdminToken();
    if (!t) return;
    adminValidate(t).then((ok) => {
      if (ok) setToken(t);
      else setAdminToken(null);
      setChecking(false);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return toast('error', 'Enter the master admin key');
    setLoading(true);
    try {
      const t = await adminLogin(key.trim());
      setToken(t);
      toast('success', 'Admin access granted');
      nav('/admin/dashboard');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (token) return <Outlet />;

  return (
    <div className="min-h-screen bg-black hero-glow flex items-center justify-center px-4">
      <div className="w-full max-w-sm animate-fadeUp">
        <div className="flex flex-col items-center text-center">
          <div className="h-16 w-16 rounded-2xl bg-emerald/12 border border-emerald/30 flex items-center justify-center">
            <ShieldCheck className="h-8 w-8 text-emerald-bright" />
          </div>
          <h1 className="font-display font-extrabold text-2xl mt-5">Admin Console</h1>
          <p className="text-ink-muted text-sm mt-1.5">{APP_NAME} — restricted area</p>
        </div>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <Input
            label="Master admin key"
            type="password"
            placeholder="Enter master key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            hint="Server-side verified · sessions expire after 24h"
          />
          <Button type="submit" loading={loading} className="w-full" size="lg">
            <KeyRound className="h-5 w-5" /> Unlock admin panel
          </Button>
        </form>

        <p className="text-center text-xs text-ink-faint mt-6 flex items-center justify-center gap-1.5">
          <Lock className="h-3.5 w-3.5" /> Protected by server-side authentication
        </p>
      </div>
    </div>
  );
}
