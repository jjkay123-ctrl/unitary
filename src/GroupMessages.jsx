import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabaseClient.js';
import CallOverlay from './CallOverlay.jsx';
import { ArrowLeft, Plus, Users, Send, Phone, Video, PhoneOff, Check, X, LoaderCircle, UserPlus } from 'lucide-react';

export default function GroupMessages({ user }) {
  const [profiles,setProfiles]=useState([]);
  const [groups,setGroups]=useState([]);
  const [selectedId,setSelectedId]=useState('');
  const [messages,setMessages]=useState([]);
  const [draft,setDraft]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [createOpen,setCreateOpen]=useState(false);
  const [groupName,setGroupName]=useState('');
  const [memberIds,setMemberIds]=useState([]);
  const [addOpen,setAddOpen]=useState(false);
  const [addIds,setAddIds]=useState([]);
  const [incomingCall,setIncomingCall]=useState(null);
  const [activeCall,setActiveCall]=useState(null);

  const loadGroups=useCallback(async()=>{
    if(!user?.id)return;
    const [g,p]=await Promise.all([
      supabase.from('unitary_groups').select('id,name,created_by,last_message_text,created_at,updated_at').order('updated_at',{ascending:false}),
      supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').neq('id',user.id).order('username').limit(100)
    ]);
    if(g.error||p.error){setError(g.error?.message||p.error?.message||'Could not load groups.');setLoading(false);return;}
    const rows=g.data||[];
    const m=rows.length?await supabase.from('unitary_group_members').select('group_id,user_id,role').in('group_id',rows.map(x=>x.id)):{data:[],error:null};
    if(m.error){setError(m.error.message);setLoading(false);return;}
    const people=new Map((p.data||[]).map(x=>[x.id,x]));
    const next=rows.map(x=>({...x,members:(m.data||[]).filter(y=>y.group_id===x.id).map(y=>({...y,profile:y.user_id===user.id?{id:user.id,username:user.user_metadata?.username,display_name:'You'}:people.get(y.user_id)}))}));
    setGroups(next);setProfiles(p.data||[]);
    setSelectedId(old=>old&&next.some(x=>x.id===old)?old:(next[0]?.id||''));
    setLoading(false);
  },[user?.id]);

  const loadMessages=useCallback(async(groupId)=>{
    if(!groupId)return;
    const {data,error:loadError}=await supabase.from('unitary_group_messages').select('id,group_id,sender_id,body,created_at').eq('group_id',groupId).order('created_at',{ascending:true}).limit(500);
    if(loadError){setError(loadError.message);return;}
    setMessages(data||[]);
  },[]);

  useEffect(()=>{loadGroups();},[loadGroups]);
  useEffect(()=>{loadMessages(selectedId);},[selectedId,loadMessages]);

  const refreshGroupCalls=useCallback(async()=>{
    const {data:participations}=await supabase.from('unitary_group_call_participants').select('call_id,status').eq('user_id',user.id).in('status',['invited','accepted']);
    const rows=participations||[];
    if(!rows.length){setIncomingCall(null);setActiveCall(null);return;}
    const {data:calls}=await supabase.from('unitary_group_calls').select('*').in('id',rows.map(x=>x.call_id)).eq('status','accepted').order('created_at',{ascending:false});
    const callsById=new Map((calls||[]).map(x=>[x.id,x]));
    const incoming=rows.find(x=>x.status==='invited'&&callsById.has(x.call_id));
    const active=rows.find(x=>x.status==='accepted'&&callsById.has(x.call_id));
    setIncomingCall(incoming?callsById.get(incoming.call_id):null);
    setActiveCall(active?callsById.get(active.call_id):null);
  },[user.id]);

  useEffect(()=>{
    let mounted=true;
    const refresh=async()=>{
      if(!mounted)return;
      await refreshGroupCalls();
    };
    const incomingId=new URLSearchParams(window.location.search).get('incomingGroupCall');
    if(incomingId){
      supabase.from('unitary_group_call_participants').select('call_id,status').eq('call_id',incomingId).eq('user_id',user.id).eq('status','invited').maybeSingle()
        .then(async({data})=>{if(data&&mounted){const {data:call}=await supabase.from('unitary_group_calls').select('*').eq('id',incomingId).eq('status','accepted').maybeSingle();if(call)setIncomingCall(call);}});
    }
    refresh();
    const timer=window.setInterval(()=>{refresh();loadGroups();},5000);
    const channel=supabase.channel('unitary-group-chat-'+user.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_group_messages'},payload=>{if(payload.new?.group_id===selectedId||payload.old?.group_id===selectedId)loadMessages(selectedId);loadGroups();})
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_groups'},()=>loadGroups())
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_group_members'},()=>loadGroups())
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_group_calls'},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'unitary_group_call_participants'},refresh)
      .subscribe();
    return()=>{mounted=false;window.clearInterval(timer);supabase.removeChannel(channel);};
  },[user.id,selectedId,refreshGroupCalls,loadMessages,loadGroups]);

  const selected=groups.find(x=>x.id===selectedId);
  const createGroup=async()=>{
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    const {data,error:createError}=await supabase.rpc('create_unitary_group',{p_name:groupName,p_member_ids:memberIds});
    if(createError){setError(createError.message);setBusy(false);return;}
    setCreateOpen(false);setGroupName('');setMemberIds([]);await loadGroups();setSelectedId(data);setNotice('Group created.');setBusy(false);
  };
  const addMembers=async()=>{
    if(busy||!selectedId||!addIds.length)return;
    setBusy(true);setError('');
    const {error:addError}=await supabase.rpc('add_unitary_group_members',{p_group_id:selectedId,p_member_ids:addIds});
    if(addError)setError(addError.message);else{setNotice('Members added.');setAddOpen(false);setAddIds([]);await loadGroups();}
    setBusy(false);
  };
  const send=async(event)=>{
    event.preventDefault();const body=draft.trim();if(!body||!selectedId||busy)return;
    setBusy(true);setError('');
    const {data,error:sendError}=await supabase.from('unitary_group_messages').insert({group_id:selectedId,sender_id:user.id,body}).select('*').single();
    if(sendError)setError(sendError.message);else{setMessages(old=>[...old,data]);setDraft('');setNotice('Message sent.');}
    setBusy(false);
  };
  const startGroupCall=async(type)=>{
    if(!selectedId||busy)return;
    setBusy(true);setError('');setNotice('');
    const {data,error:callError}=await supabase.functions.invoke('unitary-calls-supabase',{body:{action:'group-create',groupId:selectedId,type}});
    if(callError||data?.error||!data?.call)setError(data?.error||callError?.message||'Could not start the group call.');
    else{setActiveCall(data.call);setNotice('Group call started.');}
    setBusy(false);
  };
  const respond=async(decision)=>{
    if(!incomingCall||busy)return;
    setBusy(true);setError('');
    const {data,error:respondError}=await supabase.functions.invoke('unitary-calls-supabase',{body:{action:'group-respond',groupCallId:incomingCall.id,decision}});
    if(respondError||data?.error)setError(data?.error||respondError?.message||'Could not respond to the group call.');
    else{setIncomingCall(null);if(decision==='accepted')setActiveCall(data.call);}
    setBusy(false);
  };
  const endCall=async()=>{
    if(!activeCall)return;
    const action=activeCall.caller_id===user.id?'group-end':'group-leave';
    const {data,error:endError}=await supabase.functions.invoke('unitary-calls-supabase',{body:{action,groupCallId:activeCall.id}});
    if(endError||data?.error)setError(data?.error||endError?.message||'Could not leave the group call.');
    setActiveCall(null);await refreshGroupCalls();
  };

  const memberChoices=useMemo(()=>profiles.filter(x=>!selected?.members?.some(m=>m.user_id===x.id)),[profiles,selected]);
  const senderName=(id)=>id===user.id?'You':profiles.find(x=>x.id===id)?.display_name||profiles.find(x=>x.id===id)?.username||'Member';

  if(loading)return <div className="flex items-center justify-center gap-2 py-10 text-sm text-purple-100/70"><LoaderCircle className="animate-spin" size={18}/> Loading groups…</div>;

  return <div className="overflow-hidden rounded-2xl border border-white/10">
    <div className="flex items-center justify-between border-b border-white/10 p-3">
      <div><h3 className="text-sm font-semibold">Group chats</h3><p className="text-[11px] text-purple-100/50">Private conversations with your groups</p></div>
      <button onClick={()=>setCreateOpen(v=>!v)} className="flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold"><Plus size={15}/> New group</button>
    </div>
    {createOpen&&<div className="space-y-3 border-b border-white/10 p-3">
      <input value={groupName} onChange={e=>setGroupName(e.target.value)} maxLength={80} placeholder="Group name" className="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm outline-none"/>
      <p className="text-xs text-purple-100/60">Choose members (up to 11 others)</p>
      <div className="max-h-36 space-y-1 overflow-y-auto">{profiles.map(p=><label key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5"><input type="checkbox" checked={memberIds.includes(p.id)} onChange={e=>setMemberIds(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/><span>{p.display_name||p.username||'Member'} {p.username?'(@'+p.username+')':''}</span></label>)}</div>
      <div className="flex gap-2"><button onClick={createGroup} disabled={busy||!groupName.trim()||!memberIds.length||memberIds.length>11} className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold disabled:opacity-40">Create group</button><button onClick={()=>setCreateOpen(false)} className="rounded-xl border border-white/10 px-4 py-2 text-xs">Cancel</button></div>
    </div>}
    <div className="grid min-h-[420px] md:grid-cols-[190px_1fr]">
      <aside className={(selectedId?'hidden md:block':'')+' border-b border-white/10 md:border-b-0 md:border-r md:border-white/10'}>
        {groups.map(g=><button key={g.id} onClick={()=>setSelectedId(g.id)} className={'flex w-full items-center gap-2 border-b border-white/5 p-3 text-left '+(selectedId===g.id?'bg-violet-500/15':'hover:bg-white/5')}><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-500/20"><Users size={17}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{g.name}</span><span className="block text-[10px] text-white/45">{g.members.length} members</span></span></button>)}
        {!groups.length&&<p className="p-4 text-center text-xs text-white/45">No groups yet. Create one to begin.</p>}
      </aside>
      <section className={(selectedId?'':'hidden md:flex')+' min-w-0 flex-col'}>
        {selected?<><header className="flex items-center gap-2 border-b border-white/10 p-3">
          <button onClick={()=>setSelectedId('')} className="rounded-lg p-1 md:hidden" aria-label="Back to groups"><ArrowLeft size={18}/></button>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{selected.name}</p><p className="text-[10px] text-white/45">{selected.members.map(m=>m.user_id===user.id?'You':m.profile?.username?'@'+m.profile.username:m.profile?.display_name||'Member').join(', ')}</p></div>
          <button onClick={()=>setAddOpen(v=>!v)} aria-label="Add group members" title="Add members" className="rounded-xl border border-white/10 p-2"><UserPlus size={17}/></button>
          <button onClick={()=>startGroupCall('voice')} disabled={busy} aria-label="Start group voice call" title="Group voice call" className="rounded-xl border border-white/10 p-2 disabled:opacity-40"><Phone size={17}/></button>
          <button onClick={()=>startGroupCall('video')} disabled={busy} aria-label="Start group video call" title="Group video call" className="rounded-xl border border-white/10 p-2 disabled:opacity-40"><Video size={17}/></button>
        </header>
        {addOpen&&<div className="space-y-2 border-b border-white/10 p-3"><p className="text-xs text-white/60">Add members</p><div className="max-h-28 space-y-1 overflow-y-auto">{memberChoices.map(p=><label key={p.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={addIds.includes(p.id)} onChange={e=>setAddIds(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/>{p.display_name||p.username||'Member'}</label>)}</div><button onClick={addMembers} disabled={busy||!addIds.length} className="rounded-lg bg-violet-600 px-3 py-2 text-xs disabled:opacity-40">Add selected</button></div>}
        <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
          {!messages.length&&<p className="py-12 text-center text-xs text-white/45">This group is ready. Send the first message.</p>}
          {messages.map(m=><div key={m.id} className={'flex '+(m.sender_id===user.id?'justify-end':'justify-start')}><div className={'max-w-[85%] rounded-2xl px-3 py-2 '+(m.sender_id===user.id?'bg-violet-600':'border border-white/10 bg-white/5')}><p className="mb-1 text-[10px] font-semibold text-purple-100/65">{senderName(m.sender_id)}</p><p className="whitespace-pre-wrap break-words text-sm">{m.body}</p><p className="mt-1 text-right text-[9px] text-white/45">{new Date(m.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</p></div></div>)}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-white/10 p-3"><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={4000} placeholder="Message this group…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm outline-none"/><button disabled={busy||!draft.trim()} aria-label="Send group message" className="rounded-xl bg-violet-600 px-4 disabled:opacity-40"><Send size={18}/></button></form>
        </>:<div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><Users size={30} className="mb-3 text-purple-200/60"/><p className="text-sm font-semibold">Your group conversations</p><p className="mt-1 text-xs text-white/45">Create a group or select one from the list.</p></div>}
      </section>
    </div>
    {error&&<p role="alert" className="border-t border-rose-300/20 bg-rose-500/10 p-3 text-xs text-rose-100">{error}</p>}
    {notice&&<p role="status" className="border-t border-emerald-300/20 p-3 text-xs text-emerald-100">{notice}</p>}
    {incomingCall&&<div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-6" role="dialog" aria-modal="true" aria-label="Incoming group call"><div className="text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-violet-500/20"><Users size={28}/></div><h3 className="text-lg font-semibold">Incoming group {incomingCall.call_type} call</h3><p className="mt-2 text-xs text-white/60">{groups.find(g=>g.id===incomingCall.group_id)?.name||'Unitary group'}</p><div className="mt-6 flex justify-center gap-4"><button onClick={()=>respond('declined')} aria-label="Decline group call" className="rounded-full bg-rose-600 p-4"><PhoneOff/></button><button onClick={()=>respond('accepted')} aria-label="Accept group call" className="rounded-full bg-emerald-600 p-4"><Check/></button></div></div></div>}
    {activeCall&&<CallOverlay call={activeCall} peer={{display_name:groups.find(g=>g.id===activeCall.group_id)?.name||'Group call'}} onEnd={endCall}/>}
  </div>;
}
