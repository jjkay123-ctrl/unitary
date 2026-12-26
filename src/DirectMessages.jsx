import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { MessageCircle, Send, ArrowLeft, Search, Check, CheckCheck, LoaderCircle } from 'lucide-react';

function displayName(profile) {
  return profile?.display_name || profile?.full_name || (profile?.username ? '@' + profile.username : 'Unitary member');
}
function Avatar({ profile }) {
  const label = displayName(profile);
  return profile?.avatar_url
    ? <img src={profile.avatar_url} alt="" className="h-11 w-11 shrink-0 rounded-full border border-white/15 object-cover"/>
    : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 font-semibold">{String(label).replace(/^@/,'').slice(0,1).toUpperCase()}</span>;
}

export default function DirectMessages({ user }) {
  const [profiles, setProfiles] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!user?.id) return;
    setError('');
    const [peopleResult, messageResult] = await Promise.all([
      supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').neq('id', user.id).order('username').limit(100),
      supabase.from('unitary_messages').select('id,sender_id,recipient_id,body,created_at,read_at').or('sender_id.eq.' + user.id + ',recipient_id.eq.' + user.id).order('created_at', { ascending: true }).limit(500)
    ]);
    if (peopleResult.error || messageResult.error) {
      setError(peopleResult.error?.message || messageResult.error?.message || 'Could not load messages.');
      setLoading(false);
      return;
    }
    setProfiles(peopleResult.data || []);
    setMessages(messageResult.data || []);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    load();
    const channel = supabase.channel('unitary-direct-messages-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'unitary_messages' }, payload => {
        const row = payload.new || payload.old;
        if (row && (row.sender_id === user.id || row.recipient_id === user.id)) load();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load, user.id]);

  const contacts = useMemo(() => {
    const lastByPerson = new Map();
    for (const message of messages) {
      const otherId = message.sender_id === user.id ? message.recipient_id : message.sender_id;
      const prior = lastByPerson.get(otherId);
      if (!prior || new Date(message.created_at) > new Date(prior.created_at)) lastByPerson.set(otherId, message);
    }
    return profiles.map(profile => ({
      ...profile,
      lastMessage: lastByPerson.get(profile.id),
      unread: messages.filter(message => message.sender_id === profile.id && message.recipient_id === user.id && !message.read_at).length
    })).sort((a,b) => {
      if (a.lastMessage && !b.lastMessage) return -1;
      if (!a.lastMessage && b.lastMessage) return 1;
      return new Date(b.lastMessage?.created_at || 0) - new Date(a.lastMessage?.created_at || 0);
    });
  }, [profiles, messages, user.id]);

  const selected = profiles.find(profile => profile.id === selectedId);
  const conversation = messages.filter(message =>
    (message.sender_id === user.id && message.recipient_id === selectedId) ||
    (message.sender_id === selectedId && message.recipient_id === user.id)
  );

  useEffect(() => {
    if (!selectedId) return;
    const unreadIds = conversation.filter(message => message.sender_id === selectedId && message.recipient_id === user.id && !message.read_at).map(message => message.id);
    if (!unreadIds.length) return;
    const now = new Date().toISOString();
    supabase.from('unitary_messages').update({ read_at: now }).in('id', unreadIds).eq('recipient_id', user.id)
      .then(({ error: updateError }) => {
        if (updateError) setError(updateError.message);
        else setMessages(old => old.map(message => unreadIds.includes(message.id) ? { ...message, read_at: now } : message));
      });
  }, [selectedId, conversation, user.id]);

  const send = async event => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !selectedId || sending) return;
    setSending(true); setError(''); setNotice('');
    const { data, error: sendError } = await supabase.from('unitary_messages')
      .insert({ sender_id: user.id, recipient_id: selectedId, body })
      .select('id,sender_id,recipient_id,body,created_at,read_at').single();
    if (sendError) setError(sendError.message);
    else {
      setMessages(old => [...old, data]);
      setDraft('');
      setNotice('Message sent');
    }
    setSending(false);
  };

  const filtered = contacts.filter(contact => {
    const q = search.trim().toLowerCase();
    return !q || [contact.username, contact.display_name, contact.full_name].some(value => value?.toLowerCase().includes(q));
  });

  if (loading) return <div className="flex items-center justify-center gap-2 py-10 text-sm text-purple-100/70"><LoaderCircle size={18} className="animate-spin"/> Loading messages…</div>;

  return <div className="grid min-h-[430px] overflow-hidden rounded-2xl border border-white/10 md:grid-cols-[minmax(190px,0.85fr)_1.5fr]">
    <aside className={(selectedId ? 'hidden md:block' : '') + ' border-b border-white/10 md:border-b-0 md:border-r md:border-white/10'}>
      <div className="border-b border-white/10 p-3">
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2"><Search size={15} className="text-purple-200/50"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Find a person" className="min-w-0 w-full bg-transparent text-sm outline-none placeholder:text-purple-100/40"/></label>
      </div>
      <div className="max-h-[430px] overflow-y-auto">
        {filtered.map(contact => <button key={contact.id} aria-label={'Message '+(contact.username ? '@'+contact.username : displayName(contact))} onClick={()=>{setSelectedId(contact.id);setNotice('');}} className={'flex w-full items-center gap-3 border-b border-white/5 p-3 text-left hover:bg-white/5 '+(selectedId===contact.id?'bg-purple-500/15':'')}>
          <Avatar profile={contact}/>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{displayName(contact)}</span>{contact.username&&<span className="block truncate text-[10px] text-purple-200/50">@{contact.username}</span>}<span className="mt-1 block truncate text-xs text-purple-100/50">{contact.lastMessage ? (contact.lastMessage.sender_id===user.id?'You: ':'')+contact.lastMessage.body : 'Start a conversation'}</span></span>
          {contact.unread>0&&<span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold">{contact.unread}</span>}
        </button>)}
        {!filtered.length&&<p className="p-4 text-center text-xs text-purple-100/45">No people found.</p>}
      </div>
    </aside>
    <section className={(selectedId ? '' : 'hidden md:flex') + ' min-h-[430px] min-w-0 flex-col'}>
      {selected ? <>
        <header className="flex items-center gap-3 border-b border-white/10 p-3">
          <button onClick={()=>setSelectedId('')} aria-label="Back to conversations" className="rounded-lg p-1 hover:bg-white/10 md:hidden"><ArrowLeft size={19}/></button>
          <Avatar profile={selected}/>
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{displayName(selected)}</p><p className="text-[11px] text-purple-100/45">Direct conversation</p></div>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
          {!conversation.length&&<div className="py-14 text-center"><MessageCircle size={28} className="mx-auto mb-2 text-purple-200/50"/><p className="text-sm font-medium">Start the conversation</p><p className="mt-1 text-xs text-purple-100/45">Send your first message below.</p></div>}
          {conversation.map(message=><div key={message.id} className={'flex '+(message.sender_id===user.id?'justify-end':'justify-start')}>
            <div className={'max-w-[82%] rounded-2xl px-3 py-2 '+(message.sender_id===user.id?'rounded-br-sm bg-violet-600':'rounded-bl-sm border border-white/10 bg-white/5')}>
              <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
              <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/55">{new Date(message.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}{message.sender_id===user.id&&(message.read_at?<CheckCheck size={13}/>:<Check size={13}/>)}</p>
            </div>
          </div>)}
        </div>
        <form onSubmit={send} className="flex items-end gap-2 border-t border-white/10 p-3">
          <textarea value={draft} onChange={event=>setDraft(event.target.value)} maxLength={4000} rows={1} placeholder="Write a message…" className="max-h-28 min-h-11 min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm outline-none placeholder:text-purple-100/40"/>
          <button type="submit" disabled={!draft.trim()||sending} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 disabled:opacity-40">{sending?<LoaderCircle size={18} className="animate-spin"/>:<Send size={18}/>}</button>
        </form>
      </> : <div className="flex flex-1 flex-col items-center justify-center px-5 py-14 text-center"><div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-100"><MessageCircle size={25}/></div><p className="text-sm font-semibold">Your messages</p><p className="mt-1 max-w-xs text-xs leading-5 text-purple-100/50">Choose someone to open a conversation, or search for a person to start a new chat.</p></div>}
    </section>
    {error&&<p role="alert" className="col-span-full border-t border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-100">{error}</p>}
    {notice&&<p role="status" className="col-span-full border-t border-emerald-300/20 px-3 py-2 text-xs text-emerald-100">{notice}</p>}
  </div>;
}
