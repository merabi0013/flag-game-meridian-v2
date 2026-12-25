/**
 * The optional Supabase backend (accounts, history, leaderboards, admin).
 * Both values are public by design; the rules live in supabase/schema.sql.
 * Without them the app runs in guest mode.
 */
const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const hasBackend = Boolean(URL_ && KEY);

let client = null;

/** The shared client, or null without a backend. The library loads only when needed. */
export function getSupabase() {
  if (!hasBackend) return Promise.resolve(null);
  client ||= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL_, KEY, { auth: { flowType: 'pkce' } })
  );
  return client;
}
