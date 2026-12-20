import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../lib/toast';
import { Button, Input } from '../../ui';
import { APP_NAME } from '../../config';

export default function Login() {
  const nav = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) return toast('error', 'Enter email and password');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return toast('error', error.message === 'Invalid login credentials' ? 'Invalid email or password' : error.message);
    toast('success', 'Welcome back!');
    nav('/app');
  }

  return (
    <div className="min-h-screen bg-black hero-glow flex flex-col">
      <div className="px-4 pt-5">
        <Link to="/" className="inline-flex items-center gap-2 text-ink-muted hover:text-ink text-sm">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm animate-fadeUp">
          <div className="flex flex-col items-center text-center">
            <div className="h-16 w-16 rounded-2xl bg-emerald flex items-center justify-center shadow-glow">
              <MessageCircle className="h-8 w-8 text-black" />
            </div>
            <h1 className="font-display font-extrabold text-2xl mt-5">Welcome back</h1>
            <p className="text-ink-muted text-sm mt-1.5">Sign in to your {APP_NAME} dashboard</p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@business.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Sign in
            </Button>
          </form>

          <p className="text-center text-sm text-ink-muted mt-6">
            New here?{' '}
            <Link to="/register" className="text-emerald-bright font-semibold hover:underline">
              Create an account
            </Link>
          </p>
          <p className="text-center text-xs text-ink-faint mt-4">
            Administrator? <Link to="/admin" className="hover:text-ink underline underline-offset-2">Go to admin panel</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
