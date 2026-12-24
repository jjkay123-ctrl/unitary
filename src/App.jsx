import { useEffect, useState } from 'react';
import { supabase, supabaseConfigured } from './supabaseClient.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setAuthError(error.message);
        setUser(data?.session?.user ?? null);
      })
      .catch((error) => {
        if (active) setAuthError(error?.message || 'Unable to check your session.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-purple-300/25 bg-[#120a24]/75 p-7 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-purple-300/30 bg-purple-500/15 text-3xl font-bold text-purple-100">
          U
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">Unitary</h1>
        <p className="mt-2 text-sm tracking-[0.24em] text-purple-200/80">CONNECT · SHARE · BELONG</p>

        {loading ? (
          <p className="mt-7 text-purple-100">Loading Unitary...</p>
        ) : !supabaseConfigured ? (
          <div className="mt-7 rounded-2xl border border-amber-300/25 bg-amber-400/10 p-4 text-left">
            <h2 className="font-semibold text-amber-100">Supabase setup required</h2>
            <p className="mt-2 text-sm leading-6 text-purple-100/90">
              The app is running, but its Supabase connection was not included in this deployment.
              Check the GitHub repository secrets named VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY,
              then run the deployment again.
            </p>
          </div>
        ) : authError ? (
          <p className="mt-7 text-sm text-amber-100">{authError}</p>
        ) : (
          <p className="mt-7 text-purple-100/90">
            {user ? `Signed in as ${user.email}` : 'Your Unitary connection is ready.'}
          </p>
        )}
      </section>
    </main>
  );
}
