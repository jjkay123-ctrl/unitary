import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-purple-200">
        Loading Unitary...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-3xl border border-purple-400/20 bg-purple-950/40 backdrop-blur-xl p-8 text-center shadow-2xl">
        <h1 className="text-4xl font-bold tracking-tight">Unitary</h1>
        <p className="mt-3 text-purple-200/80">
          {user ? `Signed in as ${user.email}` : 'Cosmic background is live. Auth is connected.'}
        </p>
      </div>
    </div>
  );
}
