import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { MessageCircle, Send, ArrowLeft, Search, Check, CheckCheck, LoaderCircle, Paperclip, Smile, X, FileText, Image as ImageIcon, Film, Music, Phone, Video, PhoneOff, BellRing } from 'lucide-react';
import CallOverlay from './CallOverlay.jsx';

const CHAT_BUCKET = 'chat-attachments';
const MAX_FILES = 10;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MIME_BY_EXTENSION = {
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',
  mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',m4v:'video/x-m4v','3gp':'video/3gpp',mkv:'video/x-matroska',avi:'video/x-msvideo',
  mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',wav:'audio/wav',pdf:'application/pdf',txt:'text/plain',csv:'text/csv',
  doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip:'application/zip'
};
const ALLOWED_MIME = new Set(Object.values(MIME_BY_EXTENSION));
const ACCEPT_FILES = 'image/*,video/*,audio/*,.mp4,.webm,.mov,.m4v,.3gp,.mkv,.avi,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip';

function base64UrlToUint8Array(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}
function displayName(profile) {
  return profile?.display_name || profile?.full_name || (profile?.username ? '@' + profile.username : 'Unitary member');
}
function Avatar({ profile }) {
  const label = displayName(profile);
  return profile?.avatar_url
    ? <img src={profile.avatar_url} alt="" className="h-11 w-11 shrink-0 rounded-full border border-white/15 object-cover"/>
    : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 font-semibold">{String(label).replace(/^@/,'').slice(0,1).toUpperCase()}</span>;
}
function fileMime(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const aliases = {'audio/x-m4a':'audio/mp4','audio/m4a':'audio/mp4','audio/x-wav':'audio/wav'};
  const type = aliases[file.type.toLowerCase()] || file.type.toLowerCase();
  return ALLOWED_MIME.has(type) ? type : (MIME_BY_EXTENSION[ext] || '');
}
function classifyAttachment(mime) {
  if (mime === 'image/gif') return 'image';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'file';
}
function AttachmentView({ item }) {
  const name = item.file_name || (item.media_type === 'audio' ? 'Audio attachment' : item.media_type === 'image' ? 'Image attachment' : item.media_type === 'video' ? 'Video attachment' : 'Shared file');
  const [url, setUrl] = useState(item.external_url || '');
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState(false);
  const previewRef = useRef(null);
  const mime = (item.mime_type || '').toLowerCase();
  const extension = (name.split('.').pop() || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || extension === 'pdf';
  const isText = mime.startsWith('text/') || ['txt','csv','json','md','log','xml'].includes(extension);
  const canInlinePreview = isPdf || isText;

  // Sign storage URLs only as attachments approach the visible chat area.
  // Keep this effect independent of loading state: changing that state must not
  // cancel the in-flight request and leave the player stuck on "Preparing".
  const requestedRef = useRef(false);
  useEffect(() => {
    if (item.external_url || !item.storage_path || url || requestedRef.current) return undefined;
    let active = true;
    let observer;
    const loadUrl = async () => {
      if (!active || requestedRef.current) return;
      requestedRef.current = true;
      setUrlLoading(true);
      const { data, error } = await supabase.storage.from(CHAT_BUCKET).createSignedUrl(item.storage_path, 60 * 60);
      if (!active) return;
      if (error || !data?.signedUrl) setUrlError(true);
      else setUrl(data.signedUrl);
      setUrlLoading(false);
    };
    const node = previewRef.current;
    if (node && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer?.disconnect();
          loadUrl();
        }
      }, { rootMargin: '300px' });
      observer.observe(node);
    } else {
      loadUrl();
    }
    return () => { active = false; observer?.disconnect(); };
  }, [item.id, item.external_url, item.storage_path]);

  const hasUrl = Boolean(url);
  return <div ref={previewRef} className="mt-2 min-w-0 overflow-hidden rounded-xl border border-white/15 bg-black/20 p-2">
    <div className="mb-2 flex min-w-0 items-center gap-2 text-xs">
      {item.media_type === 'image' || item.media_type === 'gif' ? <ImageIcon size={16}/> : item.media_type === 'video' ? <Film size={16}/> : item.media_type === 'audio' ? <Music size={16}/> : <FileText size={16}/>}
      <span className="min-w-0 flex-1 break-all font-medium">{name}</span>
      {hasUrl && !['image','gif','video','audio'].includes(item.media_type) && !canInlinePreview && <a href={url} download={name} className="shrink-0 underline">Download</a>}
    </div>
    {urlLoading ? <p className="py-3 text-xs text-purple-100/60">Preparing attachment…</p> :
      urlError ? <p className="text-xs text-rose-200/80">This attachment could not be loaded. Please try again.</p> :
      !hasUrl ? <p className="py-2 text-xs text-purple-100/50">Attachment preview will load when visible.</p> :
      item.media_type === 'gif' ? <iframe src={url} title={name} loading="lazy" allowFullScreen className="h-64 w-full rounded-xl border-0"/> :
      item.media_type === 'image' ? <img src={url} alt={name} loading="lazy" className="max-h-80 max-w-full rounded-lg object-contain"/> :
      item.media_type === 'video' ? <video controls playsInline preload="none" src={url} className="max-h-80 w-full rounded-xl"/> :
      item.media_type === 'audio' ? <audio controls preload="metadata" src={url} className="w-full"/> :
      isPdf ? <iframe src={url + '#toolbar=1&navpanes=0'} title={name} loading="lazy" className="h-[min(70vh,560px)] w-full rounded-lg border border-white/10 bg-white"/> :
      isText ? <iframe src={url} title={name} loading="lazy" className="h-64 w-full rounded-lg border border-white/10 bg-white"/> :
      <div className="rounded-lg bg-white/5 p-3 text-xs text-purple-100/75">This document format cannot be previewed by the browser yet. You can download it from this message.</div>}
  </div>;
}

export default function DirectMessages({ user }) {
  const [profiles, setProfiles] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [gifOpen, setGifOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifs, setGifs] = useState([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState('');
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callBusy, setCallBusy] = useState(false);
  const [feedbackCall, setFeedbackCall] = useState(null);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState(false);
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const fileInput = useRef(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setError('');
    const [peopleResult, messageResult] = await Promise.all([
      supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').neq('id', user.id).order('username').limit(100),
      supabase.from('unitary_messages').select('id,sender_id,recipient_id,body,created_at,read_at,status_reply').or('sender_id.eq.' + user.id + ',recipient_id.eq.' + user.id).order('created_at', { ascending: true }).limit(500)
    ]);
    if (peopleResult.error || messageResult.error) {
      setError(peopleResult.error?.message || messageResult.error?.message || 'Could not load messages.');
      setLoading(false);
      return;
    }
    const rows = messageResult.data || [];
    let attachmentMap = new Map();
    if (rows.length) {
      const attachmentResult = await supabase.from('unitary_message_attachments').select('*').in('message_id', rows.map(row => row.id)).order('sort_order');
      if (attachmentResult.error) {
        setError(attachmentResult.error.message);
      } else {
        // Keep storage metadata in state; AttachmentView signs each URL lazily
        // only when the attachment scrolls near the visible conversation.
        for (const item of (attachmentResult.data || [])) {
          const list = attachmentMap.get(item.message_id) || [];
          list.push(item);
          attachmentMap.set(item.message_id, list);
        }
      }
    }
    setProfiles(peopleResult.data || []);
    setMessages(await Promise.all(rows.map(async row => {
      let statusReply = row.status_reply;
      if (statusReply?.thumbnail_path) {
        const { data: signed } = await supabase.storage.from('status').createSignedUrl(statusReply.thumbnail_path, 3600);
        statusReply = { ...statusReply, thumbnail_url: signed?.signedUrl || null };
      }
      return { ...row, status_reply: statusReply, attachments: attachmentMap.get(row.id) || [] };
    })));
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    load();
    const channel = supabase.channel('unitary-direct-messages-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'unitary_messages' }, payload => {
        const row = payload.new || payload.old;
        if (row && (row.sender_id === user.id || row.recipient_id === user.id)) load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'unitary_message_attachments' }, () => load())
      .subscribe();
    // Realtime can take a moment to finish subscribing after the first conversation load.
    // A lightweight refresh is a safety net so messages sent during that window are not missed.
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 20000);
    return () => {
      window.clearInterval(refreshTimer);
      supabase.removeChannel(channel);
    };
  }, [load, user.id]);

  useEffect(() => {
    let mounted = true;
    const handleCallChange = payload => {
      const row = payload.new;
      if (!row?.id || !mounted) return;
      if (row.callee_id === user.id && row.status === 'ringing') setIncomingCall(row);
      if (row.caller_id === user.id && row.status === 'accepted') setActiveCall(row);
      if (['declined','ended'].includes(row.status)) {
        setIncomingCall(current => current?.id === row.id ? null : current);
        setActiveCall(current => current?.id === row.id ? null : current);
        if (row.status === 'ended' && row.accepted_at) {
          setFeedbackCall(row);
          setFeedbackRating(0);
          setFeedbackText('');
          setFeedbackDone(false);
        }
        setNotice(row.status === 'declined' ? 'Call declined' : 'Call ended');
      }
    };
    const refreshCalls = async () => {
      const { data } = await supabase.from('unitary_calls').select('*')
        .or('caller_id.eq.' + user.id + ',callee_id.eq.' + user.id)
        .in('status', ['ringing','accepted']).order('created_at', { ascending: false }).limit(5);
      if (!mounted) return;
      const rows = data || [];
      const incoming = rows.find(row => row.callee_id === user.id && row.status === 'ringing');
      const active = rows.find(row => row.status === 'accepted') ||
        rows.find(row => row.caller_id === user.id && row.status === 'ringing');
      setIncomingCall(incoming || null);
      setActiveCall(active || null);
    };
    const incomingId = new URLSearchParams(window.location.search).get('incomingCall');
    if (incomingId) {
      supabase.from('unitary_calls').select('*').eq('id', incomingId).eq('callee_id', user.id).eq('status', 'ringing').maybeSingle()
        .then(({ data }) => { if (mounted && data) setIncomingCall(data); });
    }
    refreshCalls();
    const callRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshCalls();
    }, 2500);
    const onServiceWorkerMessage = async event => {
      if (event.data?.type !== 'UNITARY_INCOMING_CALL' || !event.data.callId) return;
      const { data } = await supabase.from('unitary_calls').select('*').eq('id', event.data.callId).eq('callee_id', user.id).eq('status', 'ringing').maybeSingle();
      if (mounted && data) setIncomingCall(data);
    };
    navigator.serviceWorker?.addEventListener('message', onServiceWorkerMessage);
    const channel = supabase.channel('unitary-calls-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'unitary_calls', filter: 'callee_id=eq.' + user.id }, handleCallChange)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'unitary_calls', filter: 'callee_id=eq.' + user.id }, handleCallChange)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'unitary_calls', filter: 'caller_id=eq.' + user.id }, handleCallChange)
      .subscribe();
    return () => { mounted = false; window.clearInterval(callRefreshTimer); navigator.serviceWorker?.removeEventListener('message', onServiceWorkerMessage); supabase.removeChannel(channel); };
  }, [user.id]);

  const enableCallNotifications = async () => {
    if (notificationsBusy) return;
    setNotificationsBusy(true); setError(''); setNotice('');
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        throw new Error('This browser does not support background call notifications. Try installing Unitary in Chrome.');
      }
      const { data: config, error: configError } = await supabase.functions.invoke('unitary-calls-supabase', { body: { action: 'push-config' } });
      if (configError || config?.error) throw new Error(config?.error || configError.message);
      if (!config?.publicKey) throw new Error('Background ringing needs VAPID push keys configured in Supabase Edge Function Secrets. The LiveKit call keys are separate.');
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Allow notifications for Unitary in your browser settings to receive incoming call alerts.');
      // Register on demand as well as from main.jsx so a delayed page-load
      // event cannot leave the notification control waiting forever.
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => window.setTimeout(() => reject(new Error('Unitary notification service did not become ready. Reload the page and try again.')), 15000))
      ]);
      if (!registration.active) throw new Error('Unitary notification service is not active yet. Reload the page and try again.');
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(config.publicKey)
        });
      }
      const { data, error: saveError } = await supabase.functions.invoke('unitary-calls-supabase', {
        body: { action: 'subscribe', subscription: subscription.toJSON() }
      });
      if (saveError || data?.error) throw new Error(data?.error || saveError?.message || 'Could not save notification settings.');
      setNotificationsEnabled(true);
      setNotice('Call notifications enabled on this device.');
    } catch (err) {
      setError(err?.message || 'Could not enable call notifications.');
    }
    setNotificationsBusy(false);
  };

  const startCall = async type => {
    if (!selectedId || callBusy || activeCall) return;
    setCallBusy(true); setError(''); setNotice('');
    const { data, error: callError } = await supabase.functions.invoke('unitary-calls-supabase', {
      body: { action: 'create', calleeId: selectedId, type }
    });
    if (callError || data?.error || !data?.call) {
      setError(data?.error || callError?.message || 'Could not start the call.');
    } else {
      setActiveCall(data.call);
      setNotice('Calling ' + displayName(selected) + '…');
    }
    setCallBusy(false);
  };

  const respondToCall = async decision => {
    if (!incomingCall || callBusy) return;
    setCallBusy(true); setError('');
    const { data, error: responseError } = await supabase.functions.invoke('unitary-calls-supabase', {
      body: { action: 'respond', callId: incomingCall.id, decision }
    });
    if (responseError || data?.error || !data?.call) {
      setError(data?.error || responseError?.message || 'Could not respond to this call.');
    } else {
      setIncomingCall(null);
      if (decision === 'accepted') setActiveCall(data.call);
      else setNotice('Call declined');
    }
    setCallBusy(false);
  };

  const endCall = async () => {
    if (!activeCall) return;
    const endedCall = { ...activeCall, status: 'ended' };
    const callId = activeCall.id;
    setActiveCall(null);
    const { data, error: endError } = await supabase.functions.invoke('unitary-calls-supabase', {
      body: { action: 'end', callId }
    });
    if (endError) setError(endError.message || 'Could not end the call cleanly.');
    else {
      setFeedbackCall(data?.call || endedCall);
      setFeedbackRating(0);
      setFeedbackText('');
      setFeedbackDone(false);
      setNotice('Call ended');
    }
  };

  const submitCallFeedback = async () => {
    if (!feedbackCall?.id || feedbackRating < 1 || feedbackSending) return;
    setFeedbackSending(true);
    setError('');
    const { error: feedbackError } = await supabase.from('unitary_call_feedback').insert({
      call_id: feedbackCall.id,
      reviewer_id: user.id,
      rating: feedbackRating,
      feedback: feedbackText.trim()
    });
    if (feedbackError) {
      setError(feedbackError.code === '23505' ? 'Feedback for this call was already submitted.' : feedbackError.message || 'Could not submit feedback.');
    } else {
      setFeedbackDone(true);
      setFeedbackCall(null);
      setNotice('Thank you for rating your call.');
    }
    setFeedbackSending(false);
  };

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

  const addFiles = incoming => {
    const next = [...files, ...Array.from(incoming || [])];
    if (next.length > MAX_FILES) { setError('You can attach up to 10 files in one message.'); return; }
    if (next.some(file => !fileMime(file))) { setError('One or more selected file types are not supported.'); return; }
    if (next.some(file => file.size <= 0 || file.size > MAX_FILE_BYTES)) { setError('Each attachment must be 25 MB or smaller.'); return; }
    if (next.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) { setError('The total attachments in one message must be 50 MB or smaller.'); return; }
    setError('');
    setFiles(next);
  };

  const uploadFiles = async (messageId, chosenFiles) => {
    const uploadedPaths = [];
    const rows = [];
    try {
      // Upload a small batch concurrently instead of waiting for every file in sequence.
      // A limit of three keeps the request load manageable on mobile connections.
      for (let start = 0; start < chosenFiles.length; start += 3) {
        const batch = chosenFiles.slice(start, start + 3);
        const results = await Promise.allSettled(batch.map(async (file, offset) => {
          const index = start + offset;
          const mime = fileMime(file);
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'attachment';
          const storagePath = user.id + '/' + selectedId + '/' + messageId + '/' + crypto.randomUUID() + '-' + safeName;
          const { error: uploadError } = await supabase.storage.from(CHAT_BUCKET).upload(storagePath, file, { contentType: mime, cacheControl: '3600', upsert: false });
          if (uploadError) throw uploadError;
          return {
            path: storagePath,
            row: {
              message_id: messageId, sender_id: user.id, recipient_id: selectedId,
              media_type: classifyAttachment(mime), storage_path: storagePath, external_url: null,
              file_name: file.name, mime_type: mime, file_size: file.size, sort_order: index
            }
          };
        }));
        for (const result of results) {
          if (result.status === 'fulfilled') {
            uploadedPaths.push(result.value.path);
            rows.push(result.value.row);
          }
        }
        const failed = results.find(result => result.status === 'rejected');
        if (failed) throw failed.reason;
      }
      rows.sort((a, b) => a.sort_order - b.sort_order);
      const { data, error: rowError } = await supabase.from('unitary_message_attachments').insert(rows).select('*');
      if (rowError) throw rowError;
      const ready = await Promise.all((data || []).map(async item => {
        const { data: signed, error: signError } = await supabase.storage.from(CHAT_BUCKET).createSignedUrl(item.storage_path, 60 * 60);
        if (signError) throw signError;
        return { ...item, url: signed.signedUrl };
      }));
      return ready;
    } catch (uploadError) {
      if (uploadedPaths.length) await supabase.storage.from(CHAT_BUCKET).remove(uploadedPaths);
      throw uploadError;
    }
  };

  const send = async event => {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !files.length) || !selectedId || sending) return;
    setSending(true); setError(''); setNotice('');
    let message = null;
    try {
      const { data, error: sendError } = await supabase.from('unitary_messages')
        .insert({ sender_id: user.id, recipient_id: selectedId, body: body || '[Attachment]' })
        .select('id,sender_id,recipient_id,body,created_at,read_at').single();
      if (sendError) throw sendError;
      message = data;
      if (files.length) setNotice('Uploading ' + files.length + ' attachment' + (files.length === 1 ? '' : 's') + '…');
      const attachments = files.length ? await uploadFiles(message.id, files) : [];
      setMessages(old => [...old, { ...message, attachments }]);
      setDraft('');
      setFiles([]);
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Message sent');
    } catch (sendError) {
      setError(sendError?.message || 'Could not send this message.');
      if (message?.id) await supabase.from('unitary_messages').delete().eq('id', message.id).eq('sender_id', user.id);
    }
    setSending(false);
  };

  const loadGifs = async (action = 'trending', query = '') => {
    setGifLoading(true); setGifError('');
    try {
      const { data: config, error: configError } = await supabase.functions.invoke('unitary-giphy-supabase', { body: { action: 'config' } });
      if (configError || config?.error || !config?.apiKey) throw new Error(config?.error || configError?.message || 'GIF search is unavailable.');
      const params = new URLSearchParams({ api_key: config.apiKey, limit: '24', rating: 'g' });
      if (action === 'search') params.set('q', query.trim());
      const response = await fetch('https://api.giphy.com/v1/gifs/' + action + '?' + params.toString(), { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('GIPHY is temporarily unavailable. Please try again.');
      const payload = await response.json();
      const results = (payload.data || []).map(gif => ({
        id: String(gif.id || ''),
        title: String(gif.title || 'GIF from GIPHY').slice(0, 100),
        fixedWidth: gif.images?.fixed_width?.url || gif.images?.fixed_width_small?.url || '',
        downsized: gif.images?.downsized?.url || gif.images?.original?.url || '',
        original: gif.images?.original?.url || '',
        creator: String(gif.user?.display_name || gif.user?.username || ''),
        sourceUrl: String(gif.url || '')
      }));
      setGifs(results);
    } catch (searchError) {
      setGifError(searchError?.message || 'GIF search is unavailable.');
      setGifs([]);
    }
    setGifLoading(false);
  };

  const sendGif = async gif => {
    if (!selectedId || sending) return;
    if (!gif.id) return;
    const embedUrl = 'https://giphy.com/embed/' + encodeURIComponent(gif.id);
    setSending(true); setError(''); setNotice('');
    try {
      const { data: message, error: sendError } = await supabase.from('unitary_messages')
        .insert({ sender_id: user.id, recipient_id: selectedId, body: '[GIF]' })
        .select('id,sender_id,recipient_id,body,created_at,read_at').single();
      if (sendError) throw sendError;
      const { data: attachment, error: attachmentError } = await supabase.from('unitary_message_attachments').insert({
        message_id: message.id, sender_id: user.id, recipient_id: selectedId,
        media_type: 'gif', storage_path: null, external_url: embedUrl,
        file_name: gif.title || 'GIF from GIPHY', mime_type: 'image/gif', file_size: 0,
        creator: gif.creator || '', source_url: gif.sourceUrl || '', sort_order: 0
      }).select('*').single();
      if (attachmentError) {
        await supabase.from('unitary_messages').delete().eq('id', message.id).eq('sender_id', user.id);
        throw attachmentError;
      }
      setMessages(old => [...old, { ...message, attachments: [{ ...attachment, url: embedUrl }] }]);
      setNotice('GIF sent');
      setGifOpen(false);
    } catch (sendError) {
      setError(sendError?.message || 'Could not send this GIF.');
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
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{displayName(contact)}</span>{contact.username&&<span className="block truncate text-[10px] text-purple-200/50">@{contact.username}</span>}<span className="mt-1 block truncate text-xs text-purple-100/50">{contact.lastMessage ? (contact.lastMessage.sender_id===user.id?'You: ':'')+(contact.lastMessage.body && !['[Attachment]','[GIF]'].includes(contact.lastMessage.body) ? contact.lastMessage.body : (contact.lastMessage.attachments?.length ? 'Attachment' : 'GIF')) : 'Start a conversation'}</span></span>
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
          <div className="ml-auto flex items-center gap-2">
            <button type="button" title="Enable incoming call notifications" aria-label="Enable call notifications" disabled={notificationsBusy} onClick={enableCallNotifications} className={'flex h-10 w-10 items-center justify-center rounded-full border border-white/10 hover:bg-white/10 disabled:opacity-40 '+(notificationsEnabled?'text-emerald-300':'')}><BellRing size={18}/></button>
            <button type="button" title="Voice call" aria-label="Start voice call" disabled={callBusy || !!activeCall} onClick={() => startCall('voice')} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 hover:bg-white/10 disabled:opacity-40"><Phone size={18}/></button>
            <button type="button" title="Video call" aria-label="Start video call" disabled={callBusy || !!activeCall} onClick={() => startCall('video')} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 hover:bg-white/10 disabled:opacity-40"><Video size={18}/></button>
          </div>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
          {!conversation.length&&<div className="py-14 text-center"><MessageCircle size={28} className="mx-auto mb-2 text-purple-200/50"/><p className="text-sm font-medium">Start the conversation</p><p className="mt-1 text-xs text-purple-100/45">Send your first message below.</p></div>}
          {conversation.map(message=><div key={message.id} className={'flex '+(message.sender_id===user.id?'justify-end':'justify-start')}>
            <div className={'max-w-[86%] min-w-0 rounded-2xl px-3 py-2 '+(message.sender_id===user.id?'rounded-br-sm bg-violet-600':'rounded-bl-sm border border-white/10 bg-white/5')}>
              {message.status_reply&&<div className="mb-2 overflow-hidden rounded-xl border border-white/15 bg-black/20">{message.status_reply.thumbnail_url&&<img src={message.status_reply.thumbnail_url} alt="Quoted Memo" loading="lazy" className="max-h-36 w-full object-cover"/>}<div className="p-2"><p className="text-[10px] font-semibold text-purple-100/65">Memo reply</p><p className="mt-1 whitespace-pre-wrap break-words text-xs text-white/80">{message.status_reply.caption||'Status update'}</p></div></div>}{message.body && !['[Attachment]','[GIF]'].includes(message.body) && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
              {(message.attachments||[]).map(item=><AttachmentView key={item.id} item={item}/>)}
              <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/55">{new Date(message.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}{message.sender_id===user.id&&(message.read_at?<CheckCheck size={13}/>:<Check size={13}/>)}</p>
            </div>
          </div>)}
        </div>
        {files.length>0&&<div className="border-t border-white/10 px-3 pt-2"><div className="flex flex-wrap gap-2">{files.map((file,index)=><span key={index} className="flex max-w-full items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px]"><span className="max-w-40 truncate">{file.name}</span><button type="button" aria-label={'Remove '+file.name} onClick={()=>setFiles(old=>old.filter((_,i)=>i!==index))}><X size={13}/></button></span>)}</div><p className="mt-1 text-[10px] text-purple-100/45">{files.length}/{MAX_FILES} files · {Math.ceil(files.reduce((n,f)=>n+f.size,0)/1024/1024)} MB of 50 MB</p></div>}
        <form onSubmit={send} className="border-t border-white/10 p-3">
          <div className="flex items-end gap-2">
            <input ref={fileInput} type="file" multiple accept={ACCEPT_FILES} className="hidden" onChange={event=>{addFiles(event.target.files);event.target.value='';}}/>
            <button type="button" title="Attach files" aria-label="Attach files" onClick={()=>fileInput.current?.click()} className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 hover:bg-white/10"><Paperclip size={18}/></button>
            <button type="button" title="Search GIFs" aria-label="Search GIFs" onClick={()=>{setGifOpen(true);setGifQuery('');loadGifs('trending');}} className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 hover:bg-white/10"><Smile size={19}/></button>
            <textarea value={draft} onChange={event=>setDraft(event.target.value)} maxLength={4000} rows={1} placeholder="Write a message…" className="max-h-28 min-h-11 min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm outline-none placeholder:text-purple-100/40"/>
            <button type="submit" disabled={(!draft.trim()&&!files.length)||sending} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 disabled:opacity-40">{sending?<LoaderCircle size={18} className="animate-spin"/>:<Send size={18}/>}</button>
          </div>
          <p className="mt-2 text-[10px] text-purple-100/40">Up to 10 files per message · 25 MB each · 50 MB total</p>
        </form>
      </> : <div className="flex flex-1 flex-col items-center justify-center px-5 py-14 text-center"><div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-100"><MessageCircle size={25}/></div><p className="text-sm font-semibold">Your messages</p><p className="mt-1 max-w-xs text-xs leading-5 text-purple-100/50">Choose someone to open a conversation, or search for a person to start a new chat.</p></div>}
    </section>
    {error&&<p role="alert" className="col-span-full border-t border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-100">{error}</p>}
    {notice&&<p role="status" className="col-span-full border-t border-emerald-300/20 px-3 py-2 text-xs text-emerald-100">{notice}</p>}
    {activeCall?.status === 'ringing' && <div className="fixed inset-0 z-[94] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#1c1035] via-[#090511] to-black p-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label="Calling">
      <div className="flex h-full w-full max-w-none flex-col items-center justify-center text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-violet-500/20">{activeCall.call_type === 'video' ? <Video size={28}/> : <Phone size={28}/>}</div>
        <p className="text-lg font-semibold">Calling {profiles.find(p => p.id === activeCall.callee_id)?.display_name || profiles.find(p => p.id === activeCall.callee_id)?.username || 'Unitary member'}</p>
        <p className="mt-1 text-sm text-purple-100/60">Waiting for them to answer…</p>
        <button type="button" disabled={callBusy} onClick={endCall} className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white disabled:opacity-50" aria-label="Cancel call"><PhoneOff/></button>
      </div>
    </div>}
    {incomingCall && !activeCall && <div className="fixed inset-0 z-[95] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#1c1035] via-[#090511] to-black p-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label="Incoming call">
      <div className="flex h-full w-full max-w-none flex-col items-center justify-center text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-violet-500/20">{incomingCall.call_type === 'video' ? <Video size={28}/> : <Phone size={28}/>}</div>
        <p className="text-lg font-semibold">{profiles.find(p => p.id === incomingCall.caller_id)?.display_name || profiles.find(p => p.id === incomingCall.caller_id)?.username || 'Unitary member'}</p>
        <p className="mt-1 text-sm text-purple-100/60">Incoming {incomingCall.call_type} call</p>
        <div className="mt-6 flex justify-center gap-4">
          <button type="button" disabled={callBusy} onClick={() => respondToCall('declined')} className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white disabled:opacity-50" aria-label="Decline call"><PhoneOff/></button>
          <button type="button" disabled={callBusy} onClick={() => respondToCall('accepted')} className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white disabled:opacity-50" aria-label="Accept call"><Phone/></button>
        </div>
      </div>
    </div>}
    {activeCall?.status === 'accepted' && <CallOverlay call={activeCall} peer={profiles.find(p => p.id === (activeCall.caller_id === user.id ? activeCall.callee_id : activeCall.caller_id))} onEnd={endCall}/>}
    {feedbackCall && <div className="fixed inset-0 z-[110] flex h-[100dvh] w-screen items-center justify-center bg-black/85 p-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label="Rate your call">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#10091f] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-violet-500/20"><Phone size={25}/></div>
        <h3 className="text-xl font-semibold">How was your call?</h3>
        <p className="mt-2 text-sm text-purple-100/60">Your rating helps us improve Unitary calling.</p>
        <div className="mt-5 flex justify-center gap-2" role="group" aria-label="Call rating">
          {[1,2,3,4,5].map(value=><button key={value} type="button" onClick={()=>setFeedbackRating(value)} aria-label={value+' star'+(value===1?'':'s')} aria-pressed={feedbackRating===value} className={'rounded-xl px-2 py-2 text-3xl transition '+(feedbackRating>=value?'text-amber-300':'text-white/25')}>★</button>)}
        </div>
        <p className="mt-1 text-xs text-purple-100/50">{feedbackRating ? ['','Poor','Fair','Good','Very good','Excellent'][feedbackRating] : 'Tap to rate from 1 to 5'}</p>
        <textarea value={feedbackText} onChange={event=>setFeedbackText(event.target.value)} maxLength={500} rows={3} placeholder="Optional feedback about call quality…" className="mt-5 w-full resize-none rounded-xl border border-white/10 bg-black/25 p-3 text-sm outline-none placeholder:text-purple-100/40"/>
        <div className="mt-4 flex gap-3">
          <button type="button" disabled={feedbackSending} onClick={()=>setFeedbackCall(null)} className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-sm">Skip</button>
          <button type="button" disabled={!feedbackRating||feedbackSending} onClick={submitCallFeedback} className="flex-1 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold disabled:opacity-40">{feedbackSending?'Sending…':'Send rating'}</button>
        </div>
      </div>
    </div>}
    {gifOpen&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3" role="dialog" aria-modal="true" aria-label="Search GIFs"><div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#10091f] shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/10 p-3"><h3 className="font-semibold">Share a GIF</h3><button onClick={()=>setGifOpen(false)} aria-label="Close GIF search" className="rounded-lg p-2 hover:bg-white/10"><X size={18}/></button></div>
      <form onSubmit={event=>{event.preventDefault();loadGifs('search',gifQuery);}} className="flex gap-2 p-3"><input value={gifQuery} onChange={event=>setGifQuery(event.target.value)} placeholder="Search GIFs…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm outline-none"/><button disabled={!gifQuery.trim()||gifLoading} className="rounded-xl bg-violet-600 px-4 text-sm font-semibold disabled:opacity-40">Search</button></form>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{gifLoading?<div className="flex items-center justify-center gap-2 py-10 text-sm text-purple-100/60"><LoaderCircle size={18} className="animate-spin"/>Finding GIFs…</div>:gifError?<p role="alert" className="py-8 text-center text-sm text-rose-200">{gifError}</p>:<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{gifs.map(gif=><button key={gif.id} type="button" onClick={()=>sendGif(gif)} disabled={sending} className="overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left hover:border-purple-300/50 disabled:opacity-50"><img src={gif.fixedWidth||gif.downsized||gif.original} alt={gif.title} loading="lazy" className="h-28 w-full object-cover"/><span className="block truncate px-2 py-1 text-[10px] text-purple-100/65">{gif.title}</span>{gif.creator&&<a href={gif.sourceUrl||'https://giphy.com'} target="_blank" rel="noreferrer" onClick={event=>event.stopPropagation()} className="block truncate px-2 pb-1 text-[9px] text-purple-100/55 underline">by {gif.creator}</a>}</button>)}</div>}</div>
      <div className="border-t border-white/10 px-3 py-2 text-center text-[11px] text-purple-100/65"><a href="https://giphy.com" target="_blank" rel="noreferrer" className="font-semibold underline">Powered by GIPHY</a></div>
    </div></div>}
  </div>;
}
