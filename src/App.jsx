import { useEffect, useState } from 'react';
import {
  Home, Clapperboard, Search, MessageCircle, UserRound, Plus,
  Sparkles, Compass, Settings, LogOut, Bell, Image as ImageIcon,
  Users, Bookmark, Menu
} from 'lucide-react';
import { supabase, supabaseConfigured } from './supabaseClient.js';

const navigation = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'reels', label: 'Reels', icon: Clapperboard },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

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
  const [loading, setLoading] = useState(supabaseConfigured);
  const [activeTab, setActiveTab] = useState('home');
  const [busy, setBusy] = useState(false);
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

  if (!supabaseConfigured || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 py-10">
        <section className="w-full max-w-md rounded-3xl border border-purple-200/20 bg-[#10091f]/90 p-7 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/20 text-3xl font-bold text-white">U</div>
          <h1 className="text-3xl font-bold text-white">Unitary</h1>
          <p className="mt-3 text-sm leading-6 text-purple-100/75">
            {!supabaseConfigured ? 'The account connection is not configured.' : 'Your session has ended. Sign in again to continue.'}
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-rose-200">{error}</p>}
          <button onClick={() => window.location.reload()} className="mt-6 w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white">Continue</button>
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
              <span className="hidden max-w-[180px] truncate text-xs text-purple-100/60 sm:block">{user.email}</span>
              <button onClick={() => setActiveTab('profile')} aria-label="Open profile" className="flex h-10 w-10 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 font-semibold text-white">{displayName.slice(0, 1).toUpperCase()}</button>
              <button onClick={handleSignOut} disabled={busy} aria-label="Log out" title="Log out" className="flex h-10 w-10 items-center justify-center rounded-full text-purple-100/70 hover:bg-white/10 lg:hidden"><LogOut size={19}/></button>
            </div>
          </header>

          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-7 sm:py-8">
            {error && <p role="alert" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{error}</p>}

            {activeTab === 'home' && (
              <>
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-purple-200/60">Your space</p>
                    <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome to Unitary</h1>
                  </div>
                  <button onClick={() => setActiveTab('messages')} aria-label="Messages" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-purple-100"><Bell size={20}/></button>
                </div>

                <div className="mb-6 rounded-3xl border border-purple-200/15 bg-gradient-to-r from-violet-700/20 via-purple-500/10 to-fuchsia-700/20 p-4 sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-400/15 text-purple-100"><Sparkles size={23}/></div>
                    <div className="min-w-0">
                      <h2 className="font-semibold">Connect · Share · Belong</h2>
                      <p className="mt-1 text-xs leading-5 text-purple-100/65">Your community starts here. Your feed will grow as you connect with people.</p>
                    </div>
                  </div>
                </div>

                <div className="mb-6 rounded-3xl border border-white/10 bg-[#10091f]/75 p-4 backdrop-blur-xl sm:p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-semibold">Stories</h2>
                    <span className="text-xs text-purple-200/50">Updates from your community</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <button onClick={() => setActiveTab('profile')} className="flex min-w-[66px] flex-col items-center gap-2">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-purple-300/60 bg-purple-500/10 text-purple-100"><Plus size={23}/></span>
                      <span className="text-xs text-purple-100/75">Your story</span>
                    </button>
                    <div className="min-w-0 flex-1 text-xs leading-5 text-purple-100/50">Stories from people you follow will appear here.</div>
                  </div>
                </div>

                <EmptyPanel icon={ImageIcon} title="Your feed is ready" description="Posts from people you follow will appear here. The next step is connecting the feed to your Unitary database so real posts can be created and displayed." />
              </>
            )}

            {activeTab === 'reels' && <EmptyPanel icon={Clapperboard} title="Reels" description="Your short-video feed will live here. Video upload, playback, and swipe navigation still need to be connected." />}
            {activeTab === 'search' && <EmptyPanel icon={Compass} title="Discover" description="Find people and explore posts from the Unitary community. Discovery will appear here when the people and posts data are connected." />}
            {activeTab === 'messages' && <EmptyPanel icon={MessageCircle} title="Messages" description="Your private conversations will appear here. Messaging needs its database and realtime connections before it can send or receive messages." />}
            {activeTab === 'profile' && (
              <div className="space-y-5">
                <div className="rounded-3xl border border-white/10 bg-[#10091f]/75 p-6 backdrop-blur-xl">
                  <div className="flex items-center gap-4">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-purple-300/50 bg-purple-500/20 text-3xl font-bold">{displayName.slice(0, 1).toUpperCase()}</div>
                    <div className="min-w-0">
                      <h1 className="truncate text-xl font-bold">{displayName}</h1>
                      <p className="mt-1 break-all text-sm text-purple-100/60">{user.email}</p>
                      <p className="mt-2 text-xs text-purple-200/60">Unitary member</p>
                    </div>
                  </div>
                </div>
                <EmptyPanel icon={Users} title="Your profile" description="Your posts, followers, following list, profile photo, and profile editing tools will be added in the profile setup step." />
                <button onClick={handleSignOut} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-purple-100 hover:bg-white/10 disabled:opacity-50"><LogOut size={18}/> {busy ? 'Signing out…' : 'Log out'}</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#090511]/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur-xl lg:hidden" aria-label="Bottom navigation">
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
