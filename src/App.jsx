import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Home, Clapperboard, Search, MessageCircle, UserRound, Plus,
  Sparkles, Compass, Settings, LogOut, Bell, Image as ImageIcon,
  Users, Bookmark, Menu, Camera, LoaderCircle, Sun, Moon
} from 'lucide-react';
import { supabase, supabaseConfigured } from './supabaseClient.js';
import UltronCompanion from './UltronCompanion.jsx';
const HomeFeed = lazy(() => import('./HomeFeed.jsx'));
const Reels = lazy(() => import('./Reels.jsx'));
const Memos = lazy(() => import('./Memos.jsx'));

const navigation = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'reels', label: 'Clips', icon: Clapperboard },
  { id: 'memos', label: 'Memos', icon: Camera },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

function ComponentLoading() {
  return <div className="flex min-h-[45vh] items-center justify-center text-sm text-purple-100"><div className="text-center"><div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-purple-200/20 border-t-purple-200" />Loading Unitary…</div></div>;
}

function EmptyPanel({ icon: Icon, title, description }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-[#10091f]/75 px-6 py-14 text-center shadow-xl backdrop-blur-xl">
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-purple-200/20 bg-purple-500/15 text-purple-100">
        <Icon size={28} />
      </div>
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-purple-100/65">{description}</p>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('unitary-theme') === 'light' ? 'light' : 'dark'; }
    catch { return 'dark'; }
  });
  useEffect(() => {
    document.documentElement.dataset.unitaryTheme = theme;
    try { localStorage.setItem('unitary-theme', theme); } catch {}
  }, [theme]);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [activeTab, setActiveTab] = useState(() => (new URLSearchParams(window.location.search).has('incomingCall') || new URLSearchParams(window.location.search).has('incomingGroupCall')) ? 'messages' : 'home');
  const [busy, setBusy] = useState(false);
  const [clipComposerOpen, setClipComposerOpen] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profileAvatar, setProfileAvatar] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInput = useRef(null);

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

  useEffect(() => {
    if (!user?.id || !supabase) return;
    let active = true;
    supabase.from('profiles').select('avatar_url').eq('id', user.id).maybeSingle()
      .then(({ data }) => { if (active) setProfileAvatar(data?.avatar_url || user.user_metadata?.avatar_url || ''); });
    return () => { active = false; };
  }, [user?.id]);

  const uploadProfilePicture = async (file) => {
    if (!file || !user?.id || !supabase || avatarBusy) return;
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) { setError('Choose a JPG, PNG, WebP or GIF image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Your profile picture must be 5 MB or smaller.'); return; }
    setAvatarBusy(true); setError(''); setMessage('');
    try {
      const extension = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
      const path = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('unitary-avatars').upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from('unitary-avatars').getPublicUrl(path);
      const avatarUrl = publicData.publicUrl;
      const { error: profileError } = await supabase.from('profiles').upsert({ id: user.id, avatar_path: path, avatar_url: avatarUrl, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (profileError) { await supabase.storage.from('unitary-avatars').remove([path]); throw profileError; }
      setProfileAvatar(avatarUrl); setMessage('Profile picture updated.');
    } catch (uploadError) { setError(uploadError?.message || 'Could not upload your profile picture.'); }
    setAvatarBusy(false);
    if (avatarInput.current) avatarInput.current.value = '';
  };

  const handleSignIn = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) {
      setError('The account connection is not configured.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter your email address and password.');
      return;
    }
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please check your details and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setMessage('');
    if (!supabase) return setError('The account connection is not configured.');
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
    if (!supabase) return;
    setBusy(true);
    setError('');
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    setBusy(false);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6 text-center">
        <div>
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-purple-200/20 border-t-purple-200" />
          <p className="text-sm text-purple-100">Loading Unitary…</p>
        </div>
      </main>
    );
  }

  if (!supabaseConfigured) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 py-10">
        <section className="w-full max-w-md rounded-3xl border border-purple-200/20 bg-[#10091f]/90 p-7 text-center shadow-2xl backdrop-blur-xl">
          <h1 className="text-3xl font-bold text-white">Unitary</h1>
          <p className="mt-3 text-sm leading-6 text-purple-100/75">The account connection is not configured. Please try again later.</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 py-10">
        <section className="w-full max-w-md rounded-3xl border border-purple-200/20 bg-[#10091f]/90 p-7 shadow-2xl backdrop-blur-xl">
          <header className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/20 text-3xl font-bold text-white">U</div>
            <h1 className="text-3xl font-bold text-white">Unitary</h1>
            <p className="mt-2 text-xs font-semibold tracking-[0.22em] text-purple-200/80">CONNECT · SHARE · BELONG</p>
          </header>
          <h2 className="text-xl font-semibold text-white">Welcome back</h2>
          <p className="mt-1 text-sm text-purple-100/70">Sign in with your Unitary email and password.</p>
          <form onSubmit={handleSignIn} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-purple-100">Email address</span>
              <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-purple-200/20 bg-black/25 px-4 py-3 text-base text-white outline-none placeholder:text-purple-200/35 focus:border-purple-300/70" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-purple-100">Password</span>
              <div className="flex rounded-xl border border-purple-200/20 bg-black/25 focus-within:border-purple-300/70">
                <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" className="min-w-0 flex-1 bg-transparent px-4 py-3 text-base text-white outline-none placeholder:text-purple-200/35" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="px-4 text-xs font-semibold text-purple-200">{showPassword ? 'Hide' : 'Show'}</button>
              </div>
            </label>
            {error && <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
            {message && <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">{message}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <button type="button" onClick={handlePasswordReset} disabled={busy} className="mt-4 w-full text-center text-sm text-purple-200/80 hover:text-white disabled:opacity-50">Forgot password?</button>
        </section>
      </main>
    );
  }

  const activeItem = navigation.find((item) => item.id === activeTab);
  const displayName = user.user_metadata?.username || user.email?.split('@')[0] || 'Member';

  return (
    <main className="min-h-screen pb-24 text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/10 px-5 py-7 lg:flex">
          <a href="#home" onClick={(event) => { event.preventDefault(); setActiveTab('home'); }} className="mb-10 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-purple-200/20 bg-purple-500/20 text-2xl font-black">U</span>
            <span className="text-2xl font-bold tracking-tight">Unitary</span>
          </a>
          <nav className="space-y-2" aria-label="Main navigation">
            {navigation.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveTab(id)} className={`flex w-full items-center gap-4 rounded-2xl px-4 py-3.5 text-left text-sm transition ${activeTab === id ? 'bg-purple-500/20 font-semibold text-white' : 'text-purple-100/70 hover:bg-white/5 hover:text-white'}`}>
                <Icon size={21} strokeWidth={activeTab === id ? 2.5 : 1.8} />
                {label}
              </button>
            ))}
          </nav>
          <div className="mt-auto space-y-2">
            <button onClick={() => setActiveTab('profile')} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm text-purple-100/70 hover:bg-white/5"><Settings size={19}/> Settings</button>
            <button onClick={handleSignOut} disabled={busy} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm text-purple-100/70 hover:bg-white/5 disabled:opacity-50"><LogOut size={19}/> {busy ? 'Signing out…' : 'Log out'}</button>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-white/10 bg-[#090511]/75 px-4 backdrop-blur-xl sm:px-7">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 text-xl font-black">U</span>
              <span className="text-xl font-bold">Unitary</span>
            </div>
            <div className="hidden text-sm font-semibold text-purple-100/70 lg:block">{activeItem?.label || 'Unitary'}</div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light cosmic theme' : 'Switch to dark cosmic theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-purple-100/80 transition hover:bg-white/10">{theme === 'dark' ? <Sun size={19}/> : <Moon size={19}/>}</button>
              <span className="hidden max-w-[180px] truncate text-xs text-purple-100/60 sm:block">{user.email}</span>
              <button onClick={() => setActiveTab('profile')} aria-label="Open profile" className="h-10 w-10 overflow-hidden rounded-full border border-purple-200/20 bg-purple-500/20 font-semibold text-white">{profileAvatar ? <img src={profileAvatar} alt="" className="h-full w-full object-cover"/> : displayName.slice(0, 1).toUpperCase()}</button>
              <button onClick={handleSignOut} disabled={busy} aria-label="Log out" title="Log out" className="flex h-10 w-10 items-center justify-center rounded-full text-purple-100/70 hover:bg-white/10 lg:hidden"><LogOut size={19}/></button>
            </div>
          </header>

          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-7 sm:py-8">
            {error && <p role="alert" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{error}</p>}

            {(activeTab === 'home' || activeTab === 'messages') && <Suspense fallback={<ComponentLoading />}><HomeFeed user={user} view={activeTab} onOpenMemos={() => setActiveTab("memos")} /></Suspense>}

            {activeTab === 'reels' && <Suspense fallback={<ComponentLoading />}><Reels user={user} onComposerChange={setClipComposerOpen} /></Suspense>}
            <Suspense fallback={null}><Memos user={user} active={activeTab === 'memos'} /></Suspense>
            {activeTab === 'assistant' && <UltronCompanion onBack={() => setActiveTab('profile')} />}
            {activeTab === 'search' && <EmptyPanel icon={Compass} title="Discover" description="Find people and explore posts from the Unitary community. Discovery will appear here when the people and posts data are connected." />}
            {activeTab === 'profile' && (
              <div className="space-y-5">
                <button type="button" onClick={() => setActiveTab('assistant')} className="flex w-full items-center gap-4 rounded-3xl border border-purple-300/20 bg-purple-500/10 p-5 text-left transition hover:bg-purple-500/15"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-400/15 text-purple-100"><Sparkles size={24}/></span><span className="min-w-0 flex-1"><span className="block font-semibold text-white">Open Ultron companion</span><span className="mt-1 block text-xs leading-5 text-purple-100/65">Set up the optional voice assistant for Android or desktop.</span></span><span className="text-purple-200">→</span></button>
                <div className="rounded-3xl border border-white/10 bg-[#10091f]/75 p-6 backdrop-blur-xl">
                  <div className="flex items-center gap-4">
                    <div className="relative h-20 w-20 shrink-0"><div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-purple-300/50 bg-purple-500/20 text-3xl font-bold">{profileAvatar ? <img src={profileAvatar} alt="Profile" className="h-full w-full object-cover"/> : displayName.slice(0, 1).toUpperCase()}</div><input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={event => uploadProfilePicture(event.target.files?.[0])}/><button type="button" aria-label="Upload profile picture" title="Upload profile picture" disabled={avatarBusy} onClick={() => avatarInput.current?.click()} className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#10091f] bg-violet-600 text-white disabled:opacity-50">{avatarBusy ? <LoaderCircle size={15} className="animate-spin"/> : <Camera size={15}/>}</button></div>
                    <div className="min-w-0">
                      <h1 className="truncate text-xl font-bold">{displayName}</h1>
                      <p className="mt-1 break-all text-sm text-purple-100/60">{user.email}</p>
                      <p className="mt-2 text-xs text-purple-200/60">Unitary member · Tap the camera to change your photo</p>
                    </div>
                  </div>
                </div>
                {message && <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">{message}</p>}
                <button onClick={handleSignOut} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-purple-100 hover:bg-white/10 disabled:opacity-50"><LogOut size={18}/> {busy ? 'Signing out…' : 'Log out'}</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <nav style={clipComposerOpen ? { display: "none" } : undefined} className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#090511]/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-xl lg:hidden" aria-label="Bottom navigation">
        <div className="mx-auto flex max-w-xl items-center justify-around">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setActiveTab(id)} aria-label={label} aria-current={activeTab === id ? 'page' : undefined} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 transition ${activeTab === id ? 'text-white' : 'text-purple-200/55'}`}>
              <Icon size={23} strokeWidth={activeTab === id ? 2.6 : 1.8}/>
              <span className="text-[10px] font-medium">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}
