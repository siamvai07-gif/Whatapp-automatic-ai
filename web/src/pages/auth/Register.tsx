import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../lib/toast';
import { Button, Input } from '../../ui';
import { APP_NAME } from '../../config';

export default function Register() {
  const nav = useNavigate();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState(true);

  useEffect(() => {
    supabase
      .from('wa_public_settings')
      .select('value')
      .eq('key', 'general')
      .maybeSingle()
      .then(({ data }) => {
        const value = (data as { value: Record<string, unknown> } | null)?.value;
        if (value && value.registration_enabled === false) setRegistrationOpen(false);
      });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!registrationOpen) return toast('error', 'Registration is currently disabled by the administrator');
    if (!email || !password) return toast('error', 'Enter email and password');
    if (password.length < 6) return toast('error', 'Password must be at least 6 characters');
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: name || email.split('@')[0] } },
    });
    setLoading(false);
    if (error) return toast('error', error.message);
    if (data.session) {
      toast('success', 'Account created — welcome!');
      nav('/app');
    } else {
      toast('success', 'Account created! You can sign in now.');
      nav('/login');
    }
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
            <h1 className="font-display font-extrabold text-2xl mt-5">Create your account</h1>
            <p className="text-ink-muted text-sm mt-1.5">Start automating WhatsApp in minutes</p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4">
            {!registrationOpen && (
              <div className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
                Registration is currently disabled. Please contact the administrator.
              </div>
            )}
            <Input
              label="Full name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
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
              autoComplete="new-password"
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" loading={loading} className="w-full" size="lg" disabled={!registrationOpen}>
              Create account
            </Button>
          </form>

          <p className="text-center text-sm text-ink-muted mt-6">
            Already registered?{' '}
            <Link to="/login" className="text-emerald-bright font-semibold hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
