import { useEffect, useState } from 'react';
import { supabase, supabaseConfigured } from './supabaseClient.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;

    supabase.auth.getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        setUser(data?.session?.user ?? null);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to check your session.');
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

  const clearFeedback = () => {
    setError('');
    setMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    clearFeedback();

    if (!supabase) {
      setError('Supabase is not configured for this deployment.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter your email address and password.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (data.session) {
          setMessage('Your account has been created.');
        } else {
          setMessage('Check your email for the confirmation link, then return here to sign in.');
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
      }
    } catch (err) {
      setError(err?.message || 'Authentication could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    clearFeedback();
    if (!supabase) return setError('Supabase is not configured.');
    if (!email.trim()) return setError('Enter your email address first.');
    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (resetError) throw resetError;
      setMessage('If an account exists for that email, a password-reset link has been sent.');
    } catch (err) {
      setError(err?.message || 'Unable to request a password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    clearFeedback();
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    setBusy(false);
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    clearFeedback();
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-8 sm:px-6">
      <section className="w-full max-w-md rounded-[28px] border border-purple-200/20 bg-[#10091f]/85 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <header className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-purple-200/30 bg-purple-500/15 text-3xl font-bold text-white shadow-lg shadow-purple-950/40">
            U
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-white">Unitary</h1>
          <p className="mt-2 text-[11px] font-semibold tracking-[0.28em] text-purple-200/80">
            CONNECT · SHARE · BELONG
          </p>
        </header>

        {loading ? (
          <div className="py-8 text-center text-sm text-purple-100">
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-purple-300/25 border-t-purple-200" />
            Loading Unitary…
          </div>
        ) : !supabaseConfigured ? (
          <div className="rounded-2xl border border-amber-300/25 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">
            Supabase connection is not configured in this deployment. Check the GitHub Actions
            secrets named VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then deploy again.
          </div>
        ) : user ? (
          <div className="text-center">
            <div className="mb-3 text-2xl">✦</div>
            <h2 className="text-xl font-semibold text-white">You’re signed in</h2>
            <p className="mt-2 break-all text-sm text-purple-200">{user.email}</p>
            <p className="mt-4 text-sm text-purple-100/80">
              Your Unitary account connection is active.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="mt-7 w-full rounded-xl border border-purple-200/25 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
            >
              {busy ? 'Please wait…' : 'Log out'}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-white">
                {mode === 'signup' ? 'Create your account' : 'Welcome back'}
              </h2>
              <p className="mt-1 text-sm text-purple-200/75">
                {mode === 'signup'
                  ? 'Join Unitary with your email address.'
                  : 'Sign in to continue to Unitary.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-purple-100">Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-purple-200/20 bg-black/25 px-4 py-3 text-base text-white outline-none placeholder:text-purple-200/35 focus:border-purple-300/70 focus:ring-2 focus:ring-purple-500/20"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-purple-100">Password</span>
                <div className="flex rounded-xl border border-purple-200/20 bg-black/25 focus-within:border-purple-300/70 focus-within:ring-2 focus-within:ring-purple-500/20">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="min-w-0 flex-1 bg-transparent px-4 py-3 text-base text-white outline-none placeholder:text-purple-200/35"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="px-4 text-xs font-semibold text-purple-200 hover:text-white"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>

              {mode === 'signup' && (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-purple-100">Confirm password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Enter your password again"
                    className="w-full rounded-xl border border-purple-200/20 bg-black/25 px-4 py-3 text-base text-white outline-none placeholder:text-purple-200/35 focus:border-purple-300/70 focus:ring-2 focus:ring-purple-500/20"
                  />
                </label>
              )}

              {error && (
                <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">
                  {error}
                </p>
              )}
              {message && (
                <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-purple-950/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            </form>

            {mode === 'login' && (
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={busy}
                className="mt-4 w-full text-center text-sm text-purple-200/80 hover:text-white disabled:opacity-50"
              >
                Forgot password?
              </button>
            )}

            <div className="mt-6 border-t border-purple-200/15 pt-5 text-center text-sm text-purple-100/75">
              {mode === 'signup' ? 'Already have an account?' : 'New to Unitary?'}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
                className="ml-2 font-semibold text-purple-200 underline-offset-4 hover:text-white hover:underline"
              >
                {mode === 'signup' ? 'Sign in' : 'Create account'}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
