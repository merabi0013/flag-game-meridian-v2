/**
 * Google/Discord sign-in through Supabase Auth. Guest mode is the fallback
 * whenever no backend is configured; nothing here blocks gameplay.
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase, hasBackend } from '../utils/supabase';

/** Leaves for the provider and comes back to the page the player was on. */
export async function login(provider) {
  const supabase = await getSupabase();
  await supabase?.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
}

async function toUser(supabase, session) {
  if (!session) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('name, is_admin, status')
    .eq('id', session.user.id)
    .maybeSingle();
  if (profile?.status === 'disabled') {
    await supabase.auth.signOut();
    return null;
  }
  return {
    id: session.user.id,
    provider: session.user.app_metadata?.provider,
    email: session.user.email,
    name: profile?.name,
    isAdmin: Boolean(profile?.is_admin),
  };
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [checked, setChecked] = useState(!hasBackend);

  useEffect(() => {
    let cancelled = false;
    let subscription;
    getSupabase().then((supabase) => {
      if (!supabase || cancelled) return;
      // Fires once with the stored session, then on every sign-in and sign-out.
      ({ data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'TOKEN_REFRESHED') return;
        // Supabase calls must not run inside this callback, hence the timeout.
        setTimeout(async () => {
          const next = await toUser(supabase, session);
          if (cancelled) return;
          setUser(next);
          setChecked(true);
        }, 0);
      }));
    });
    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const logout = useCallback(async () => {
    const supabase = await getSupabase();
    await supabase?.auth.signOut();
    setUser(null);
  }, []);

  return { user, backendReachable: hasBackend, checked, logout };
}
