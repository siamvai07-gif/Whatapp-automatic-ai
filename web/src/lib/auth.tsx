import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile, UserLimits } from './types';

interface AuthCtx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  limits: UserLimits | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  featureEnabled: (key: string) => boolean;
}

const Ctx = createContext<AuthCtx>({
  session: null,
  user: null,
  profile: null,
  limits: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
  featureEnabled: () => true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [limits, setLimits] = useState<UserLimits | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string, email?: string | null) => {
    let [{ data: p }, { data: l }] = await Promise.all([
      supabase.from('wa_profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('wa_user_limits').select('*').eq('user_id', uid).maybeSingle(),
    ]);
    // Self-heal: ensure profile + limits rows exist (e.g. if the signup trigger was bypassed)
    if (!p) {
      await supabase.from('wa_profiles').upsert({ id: uid, email: email ?? null }, { onConflict: 'id' });
      const { data: created } = await supabase.from('wa_profiles').select('*').eq('id', uid).maybeSingle();
      p = created;
    }
    if (!l) {
      await supabase.from('wa_user_limits').upsert({ user_id: uid }, { onConflict: 'user_id' });
      const { data: created } = await supabase.from('wa_user_limits').select('*').eq('user_id', uid).maybeSingle();
      l = created;
    }
    setProfile((p as Profile) ?? null);
    setLimits((l as UserLimits) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) {
        loadProfile(data.session.user.id, data.session.user.email).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s);
      if (s?.user) loadProfile(s.user.id, s.user.email);
      else {
        setProfile(null);
        setLimits(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (session?.user) await loadProfile(session.user.id, session.user.email);
  }, [session, loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setLimits(null);
  }, []);

  const featureEnabled = useCallback(
    (key: string) => {
      if (!limits?.features) return true;
      return limits.features[key] !== false;
    },
    [limits]
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      limits,
      loading,
      refreshProfile,
      signOut,
      featureEnabled,
    }),
    [session, profile, limits, loading, refreshProfile, signOut, featureEnabled]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}
