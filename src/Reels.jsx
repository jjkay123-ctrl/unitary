import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { Heart, MessageCircle, Bookmark, Share2, MoreHorizontal, Plus, X, Volume2, VolumeX, Trash2, Send, UserPlus, Check, LoaderCircle, Download, Flag, Clapperboard, Play } from 'lucide-react';

const BUCKET = 'post-media';
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_RECOVERY_BLOB_BYTES = 25 * 1024 * 1024;
const MAX_SECONDS = 600;

const REEL_FILTERS = [
  { id: 'original', name: 'Original', css: 'none' },
  { id: 'clarendon', name: 'Clarendon', css: 'contrast(1.18) saturate(1.28) brightness(1.04)' },
  { id: 'gingham', name: 'Gingham', css: 'brightness(1.08) hue-rotate(-8deg) saturate(.82)' },
  { id: 'moon', name: 'Moon', css: 'grayscale(1) contrast(1.12) brightness(1.08)' },
  { id: 'lark', name: 'Lark', css: 'saturate(.78) brightness(1.12) contrast(.96)' },
  { id: 'reyes', name: 'Reyes', css: 'sepia(.22) contrast(.88) brightness(1.12) saturate(.78)' },
  { id: 'juno', name: 'Juno', css: 'saturate(1.35) contrast(1.08) hue-rotate(-8deg)' },
  { id: 'slumber', name: 'Slumber', css: 'saturate(.66) brightness(1.08) sepia(.18)' },
  { id: 'aden', name: 'Aden', css: 'sepia(.18) saturate(.85) hue-rotate(-12deg) brightness(1.08)' },
  { id: 'perpetua', name: 'Perpetua', css: 'saturate(1.12) contrast(1.05) hue-rotate(8deg)' },
];

function filterAtIntensity(filter, intensity) {
  if (!filter || filter.id === 'original' || intensity <= 0) return 'none';
  const amount = Math.max(0, Math.min(100, intensity)) / 100;
  const templates = {
    clarendon: `contrast(${1 + .18 * amount}) saturate(${1 + .28 * amount}) brightness(${1 + .04 * amount})`,
    gingham: `brightness(${1 + .08 * amount}) hue-rotate(${-8 * amount}deg) saturate(${1 - .18 * amount})`,
    moon: `grayscale(${amount}) contrast(${1 + .12 * amount}) brightness(${1 + .08 * amount})`,
    lark: `saturate(${1 - .22 * amount}) brightness(${1 + .12 * amount}) contrast(${1 - .04 * amount})`,
    reyes: `sepia(${.22 * amount}) contrast(${1 - .12 * amount}) brightness(${1 + .12 * amount}) saturate(${1 - .22 * amount})`,
    juno: `saturate(${1 + .35 * amount}) contrast(${1 + .08 * amount}) hue-rotate(${-8 * amount}deg)`,
    slumber: `saturate(${1 - .34 * amount}) brightness(${1 + .08 * amount}) sepia(${.18 * amount})`,
    aden: `sepia(${.18 * amount}) saturate(${1 - .15 * amount}) hue-rotate(${-12 * amount}deg) brightness(${1 + .08 * amount})`,
    perpetua: `saturate(${1 + .12 * amount}) contrast(${1 + .05 * amount}) hue-rotate(${8 * amount}deg)`,
  };
  return templates[filter.id] || 'none';
}

async function exportFilteredVideo(file, filterCss, onProgress) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Filtered video export is not supported by this browser. Try the latest Chrome browser.');
  }
  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = false;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;
  const waitFor = (target, eventName) => new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('The video could not be prepared for filtering.')); };
    const cleanup = () => { target.removeEventListener(eventName, done); target.removeEventListener('error', fail); };
    target.addEventListener(eventName, done, { once: true });
    target.addEventListener('error', fail, { once: true });
  });
  try {
    if (!video.videoWidth) await waitFor(video, 'loadedmetadata');
    const scale = Math.min(1, 1080 / video.videoWidth, 1920 / video.videoHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not prepare the video editor.');
    const canvasStream = canvas.captureStream(30);
    let sourceStream = null;
    try { sourceStream = video.captureStream?.() || video.mozCaptureStream?.(); } catch {}
    if (sourceStream) sourceStream.getAudioTracks().forEach(track => canvasStream.addTrack(track));
    const mimeType = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('This browser cannot export the edited video format.');
    const recorder = new MediaRecorder(canvasStream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    const finished = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
      recorder.onerror = () => reject(new Error('The edited video could not be exported. Please try again.'));
    });
    await video.play();
    recorder.start(500);
    let lastProgress = 0;
    await new Promise((resolve, reject) => {
      let raf = 0;
      const draw = () => {
        if (video.ended) { cancelAnimationFrame(raf); resolve(); return; }
        context.filter = filterCss;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const progress = Math.min(99, Math.floor((video.currentTime / video.duration) * 100));
        if (progress !== lastProgress) { lastProgress = progress; onProgress?.(progress); }
        raf = requestAnimationFrame(draw);
      };
      video.addEventListener('ended', () => { cancelAnimationFrame(raf); resolve(); }, { once: true });
      video.addEventListener('error', () => { cancelAnimationFrame(raf); reject(new Error('The video stopped while applying the filter.')); }, { once: true });
      draw();
    });
    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await finished;
    if (!blob.size) throw new Error('The edited video export was empty. Please try again.');
    onProgress?.(100);
    return blob;
  } finally {
    video.pause();
    video.src = '';
    URL.revokeObjectURL(sourceUrl);
  }
}

const mediaUrl = (path) => supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);

function Avatar({ profile }) {
  const src = profile?.avatar_url || (profile?.avatar_path ? supabase.storage.from('unitary-avatars').getPublicUrl(profile.avatar_path).data.publicUrl : '');
  const label = profile?.username || profile?.display_name || 'U';
  return src
    ? <img src={src} alt="" className="h-10 w-10 rounded-full border border-white/30 object-cover" />
    : <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-violet-700 font-bold">{String(label).slice(0,1).toUpperCase()}</span>;
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => { const duration = video.duration; URL.revokeObjectURL(url); resolve(duration); };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This video could not be read. Choose an MP4 or WebM video.')); };
    video.src = url;
  });
}

export default function Reels({ user }) {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState(null);
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : '', [file]);
  const [selectedFilter, setSelectedFilter] = useState('original');
  const [filterIntensity, setFilterIntensity] = useState(100);
  const [composerStep, setComposerStep] = useState('select');
  const [exportProgress, setExportProgress] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [commentsReel, setCommentsReel] = useState(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [replyParent, setReplyParent] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [following, setFollowing] = useState([]);
  const [muted, setMuted] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [bufferingId, setBufferingId] = useState(null);
  const [menuReel, setMenuReel] = useState(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState([]);
  const [pendingLikeIds, setPendingLikeIds] = useState([]);
  const [downloadLink, setDownloadLink] = useState(null);
  const videoRefs = useRef(new Map());
  const retryTimers = useRef(new Map());
  const spinnerTimers = useRef(new Map());
  const retryCounts = useRef(new Map());
  const fallbackBlobUrls = useRef(new Map());
  const frameWatchdogs = useRef(new Map());
  const scrollRef = useRef(null);
  const uploadInput = useRef(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { for (const url of fallbackBlobUrls.current.values()) URL.revokeObjectURL(url); fallbackBlobUrls.current.clear(); }, []);
  useEffect(() => () => { for (const timer of retryTimers.current.values()) clearTimeout(timer); for (const timer of spinnerTimers.current.values()) clearTimeout(timer); retryTimers.current.clear(); spinnerTimers.current.clear(); }, []);
  useEffect(() => () => { for (const entry of frameWatchdogs.current.values()) entry.cancel(); frameWatchdogs.current.clear(); }, []);

  const loadReels = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoading(true); setError('');
    try {
      const { data: rows, error: reelsError } = await supabase
        .from('unitary_reel_containers')
        .select('id,user_id,caption,media_path,status,created_at,published_at')
        .eq('status','PUBLISHED')
        .order('published_at',{ascending:false})
        .limit(60);
      if (reelsError) throw reelsError;
      const list = rows || [];
      if (!list.length) { setReels([]); setLoading(false); return; }
      const ids = [...new Set(list.map(r=>r.user_id))];
      const reelIds = list.map(r=>r.id);
      let localSaved = [];
      try { const parsed = JSON.parse(window.localStorage.getItem('unitary_saved_reels:'+user.id) || '[]'); if (Array.isArray(parsed)) localSaved = parsed.filter(x=>typeof x==='string'); } catch {}
      const [profilesRes,likesRes,commentsRes,followingRes] = await Promise.all([
        supabase.from('profiles').select('id,username,display_name,full_name,avatar_url,avatar_path').in('id',ids),
        supabase.from('unitary_reel_likes').select('reel_id,user_id').in('reel_id',reelIds),
        supabase.from('unitary_reel_comments').select('id,reel_id,user_id,parent_id,content,created_at').in('reel_id',reelIds).order('created_at',{ascending:true}),
        supabase.from('follows').select('following_id').eq('follower_id',user.id).in('following_id',ids)
      ]);
      for (const result of [profilesRes,likesRes,commentsRes,followingRes]) if (result.error) throw result.error;
      const commentUserIds = [...new Set((commentsRes.data||[]).map(c=>c.user_id))];
      const commentProfilesRes = commentUserIds.length
        ? await supabase.from('profiles').select('id,username,display_name,avatar_url,avatar_path').in('id',commentUserIds)
        : {data:[],error:null};
      if (commentProfilesRes.error) throw commentProfilesRes.error;
      const profileMap = new Map((profilesRes.data||[]).map(p=>[p.id,p]));
      const commentProfileMap = new Map((commentProfilesRes.data||[]).map(p=>[p.id,p]));
      const hydrated = await Promise.all(list.map(async r=>{
        const signed = await mediaUrl(r.media_path);
        if (signed.error) throw signed.error;
        return {
          ...r,
          url:signed.data.signedUrl,
          profile:profileMap.get(r.user_id),
          likes:(likesRes.data||[]).filter(x=>x.reel_id===r.id),
          comments:(commentsRes.data||[]).filter(x=>x.reel_id===r.id).map(c=>({...c,profile:commentProfileMap.get(c.user_id)})),
          saved:localSaved.includes(r.id)
        };
      }));
      setReels(hydrated);
      setSavedIds(localSaved);
      setFollowing((followingRes.data||[]).map(x=>x.following_id));
      const sharedId = new URLSearchParams(window.location.search).get('reel');
      if (sharedId) setActiveId(sharedId);
    } catch (e) {
      setError(e?.message || 'Could not load Clips.');
    } finally { setLoading(false); }
  },[user?.id]);

  useEffect(()=>{ loadReels(); },[loadReels]);

  useEffect(()=>{
    if (!reels.length) return;
    const nodes = [...videoRefs.current.entries()];
    const observer = new IntersectionObserver(entries=>{
      const visible = entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
      if (!visible) return;
      const id = visible.target.dataset.reelId;
      setActiveId(id);
    },{root:scrollRef.current,threshold:[0.35,0.6,0.85]});
    nodes.forEach(([,node])=>node&&observer.observe(node));
    return ()=>observer.disconnect();
  },[reels]);

  useEffect(()=>{
    for (const [id,video] of videoRefs.current.entries()) {
      if (!video) continue;
      if (id===activeId) {
        video.muted = muted;
        if (video.readyState < 2) setBufferingId(id);
        const promise = video.play();
        if (promise?.catch) promise.catch(()=>{ video.muted=true; setMuted(true); setBufferingId(null); });
      } else {
        video.pause();
        try { video.currentTime = 0; } catch {}
      }
    }
  },[activeId,muted,reels]);

  // Detect audio continuing while decoded video frames stop advancing.
  // Use requestVideoFrameCallback when available and decoded-frame counters
  // as a fallback for mobile browsers that do not implement that API.
  useEffect(() => {
    const video = videoRefs.current.get(activeId);
    if (!video) return;
    let stopped = false;
    let frameId = null;
    let lastFrameAt = performance.now();
    let lastFrameMediaTime = Number(video.currentTime) || 0;
    const readFrameCount = () => {
      try {
        if (typeof video.getVideoPlaybackQuality === 'function') {
          const count = Number(video.getVideoPlaybackQuality().totalVideoFrames);
          if (Number.isFinite(count)) return count;
        }
      } catch {}
      const webkitCount = Number(video.webkitDecodedFrameCount);
      return Number.isFinite(webkitCount) ? webkitCount : null;
    };
    let lastFrameCount = readFrameCount();
    let recovering = false;
    const onFrame = (_now, metadata) => {
      if (stopped) return;
      lastFrameAt = performance.now();
      lastFrameMediaTime = Number(metadata?.mediaTime ?? video.currentTime) || 0;
      lastFrameCount = readFrameCount();
      frameId = video.requestVideoFrameCallback(onFrame);
    };
    if (typeof video.requestVideoFrameCallback === 'function') {
      frameId = video.requestVideoFrameCallback(onFrame);
    }
    const watchdog = setInterval(async () => {
      if (stopped || recovering || document.visibilityState !== 'visible' || video.paused || video.ended) return;
      const currentTime = Number(video.currentTime) || 0;
      const frameCount = readFrameCount();
      if (frameCount !== null && lastFrameCount !== null && frameCount > lastFrameCount) {
        lastFrameCount = frameCount;
        lastFrameAt = performance.now();
        lastFrameMediaTime = currentTime;
      }
      const timeAdvanced = currentTime > lastFrameMediaTime + 0.75;
      const framesStopped = performance.now() - lastFrameAt > 3500;
      if (!timeAdvanced || !framesStopped) return;
      const attempts = retryCounts.current.get(activeId) || 0;
      if (attempts >= 2) {
        setBufferingId(value => value === activeId ? null : value);
        setError('The video picture stopped updating on this device. Tap the Clip to try playback again.');
        return;
      }
      const reel = reels.find(item => item.id === activeId);
      if (!reel?.media_path) return;
      recovering = true;
      retryCounts.current.set(activeId, attempts + 1);
      video.dataset.resumeAt = String(currentTime);
      setBufferingId(activeId);
      lastFrameAt = performance.now();
      lastFrameMediaTime = currentTime;
      video.pause();
      try {
        if (attempts === 0) {
          // Refresh the signed URL; simply calling load() on the same URL
          // cannot repair an expired or unhealthy mobile media request.
          const { data, error: signedUrlError } = await mediaUrl(reel.media_path);
          if (signedUrlError || !data?.signedUrl) throw signedUrlError || new Error('A fresh video link could not be created.');
          if (!stopped && videoRefs.current.get(activeId) === video) {
            updateReel(activeId, item => ({ ...item, url: data.signedUrl }));
          }
        } else {
          // If a refreshed range stream still freezes, use a bounded local
          // copy so the mobile decoder no longer depends on range requests.
          const response = await fetch(video.currentSrc || video.src, { cache: 'no-store' });
          if (!response.ok) throw new Error(`Video recovery failed (HTTP ${response.status}).`);
          const videoBlob = await response.blob();
          if (!videoBlob.size || videoBlob.size > MAX_RECOVERY_BLOB_BYTES) {
            throw new Error('This Clip is too large for automatic on-device recovery. Tap to retry playback.');
          }
          if (!stopped && videoRefs.current.get(activeId) === video) {
            const blobUrl = URL.createObjectURL(videoBlob);
            const previousBlobUrl = fallbackBlobUrls.current.get(activeId);
            if (previousBlobUrl) URL.revokeObjectURL(previousBlobUrl);
            fallbackBlobUrls.current.set(activeId, blobUrl);
            updateReel(activeId, item => ({ ...item, url: blobUrl }));
          }
        }
        setError('');
      } catch (recoveryError) {
        setBufferingId(value => value === activeId ? null : value);
        setError(recoveryError?.message || 'Could not restart the video picture. Tap the Clip to retry.');
      } finally {
        recovering = false;
      }
    }, 1200);
    frameWatchdogs.current.set(activeId, { watchdog, cancel: () => {
      stopped = true;
      clearInterval(watchdog);
      if (frameId !== null && typeof video.cancelVideoFrameCallback === 'function') {
        try { video.cancelVideoFrameCallback(frameId); } catch {}
      }
    }});
    return () => {
      const entry = frameWatchdogs.current.get(activeId);
      if (entry) entry.cancel();
      frameWatchdogs.current.delete(activeId);
    };
  }, [activeId, reels]);

  useEffect(()=>{
    if (!activeId) return;
    const row = reels.find(r=>r.id===activeId);
    if (!row) return;
    supabase.from('unitary_reel_views').upsert(
      {reel_id:row.id,user_id:user.id,view_count:1,last_viewed_at:new Date().toISOString()},
      {onConflict:'reel_id,user_id'}
    ).then(({error: viewError})=>{ if(viewError) console.warn('Reel view not recorded:',viewError.message); });
  },[activeId,user?.id]);

  const handleVideoWaiting = id => {
    const video = videoRefs.current.get(id);
    if (!video || id !== activeId) return;
    // Delay the spinner slightly to avoid flashing during brief buffer gaps.
    if (!spinnerTimers.current.has(id)) {
      const spinnerTimer = setTimeout(() => {
        spinnerTimers.current.delete(id);
        const current = videoRefs.current.get(id);
        if (current && id === activeId && !current.paused && current.readyState < 3) setBufferingId(id);
      }, 450);
      spinnerTimers.current.set(id, spinnerTimer);
    }
    // Keep one recovery timer: repeated waiting/stalled events must not reset
    // the clock and prevent recovery from ever running.
    if (retryTimers.current.has(id)) return;
    const stalledAtTime = Number(video.currentTime) || 0;
    const timer = setTimeout(async () => {
      const current = videoRefs.current.get(id);
      retryTimers.current.delete(id);
      if (!current || id !== activeId) {
        const spinnerTimer = spinnerTimers.current.get(id);
        if (spinnerTimer) clearTimeout(spinnerTimer);
        spinnerTimers.current.delete(id);
        return;
      }
      const advanced = Number(current.currentTime) > stalledAtTime + 0.35;
      if (!current.paused && current.readyState >= 2 && advanced) {
        setBufferingId(value => value === id ? null : value);
        return;
      }

      const attempts = retryCounts.current.get(id) || 0;
      if (attempts >= 2) {
        setBufferingId(value => value === id ? null : value);
        setError('This Reel could not keep a stable stream. Tap the video to retry.');
        return;
      }

      const reel = reels.find(item => item.id === id);
      if (!reel?.media_path) {
        setBufferingId(value => value === id ? null : value);
        setError('This Reel is still buffering. Tap the video to retry playback.');
        return;
      }

      retryCounts.current.set(id, attempts + 1);
      const resumeAt = Number(current.currentTime) || stalledAtTime;
      current.dataset.resumeAt = String(resumeAt);
      try {
        if (attempts === 0) {
          // First recovery: renew the signed URL without downloading the video.
          const { data, error: signedUrlError } = await mediaUrl(reel.media_path);
          if (signedUrlError || !data?.signedUrl) throw signedUrlError || new Error('A fresh video link could not be created.');
          if (id !== activeId || videoRefs.current.get(id) !== current) return;
          updateReel(id, item => ({ ...item, url: data.signedUrl }));
        } else {
          // Second recovery: bypass repeated HTTP range-stream stalls by loading
          // the bounded Reel file as a Blob (uploads are limited to 25 MB).
          const response = await fetch(current.currentSrc || current.src, { cache: 'no-store' });
          if (!response.ok) throw new Error(`Video recovery failed (HTTP ${response.status}).`);
          const videoBlob = await response.blob();
          if (!videoBlob.size || videoBlob.size > MAX_RECOVERY_BLOB_BYTES) throw new Error('The video could not be recovered safely.');
          if (id !== activeId || videoRefs.current.get(id) !== current) return;
          const blobUrl = URL.createObjectURL(videoBlob);
          const previousBlobUrl = fallbackBlobUrls.current.get(id);
          if (previousBlobUrl) URL.revokeObjectURL(previousBlobUrl);
          fallbackBlobUrls.current.set(id, blobUrl);
          updateReel(id, item => ({ ...item, url: blobUrl }));
        }
        setError('');
      } catch (recoveryError) {
        setBufferingId(value => value === id ? null : value);
        setError(recoveryError?.message || 'Could not reconnect this Reel. Tap to retry.');
      }
    }, 12000);
    retryTimers.current.set(id, timer);
  };

  const handleVideoMetadata = id => {
    const video = videoRefs.current.get(id);
    if (!video) return;
    const resumeAt = Number(video.dataset.resumeAt || 0);
    delete video.dataset.resumeAt;
    const resumePlayback = () => {
      if (id !== activeId) return;
      video.muted = muted;
      video.play().catch(() => {
        video.muted = true;
        setMuted(true);
        video.play().catch(() => setBufferingId(null));
      });
    };
    if (resumeAt > 0 && Number.isFinite(resumeAt) && resumeAt < (video.duration || Infinity)) {
      const onSeeked = () => resumePlayback();
      video.addEventListener('seeked', onSeeked, { once: true });
      try { video.currentTime = resumeAt; }
      catch { video.removeEventListener('seeked', onSeeked); resumePlayback(); }
    } else {
      resumePlayback();
    }
  };

  const handleVideoTap = id => {
    const video = videoRefs.current.get(id);
    if (!video || id !== activeId) return;
    if (video.paused || video.error || video.readyState < 2) {
      setBufferingId(id);
      if (video.error || video.networkState === 3) video.load();
      video.play().catch(() => {
        video.muted = true;
        setMuted(true);
        video.play().catch(() => {
          setBufferingId(value => value === id ? null : value);
          setError('Playback could not restart. Please try opening this Reel again.');
        });
      });
      return;
    }
    setMuted(value => !value);
  };

  const handleVideoPlaying = id => {
    const timer = retryTimers.current.get(id);
    if (timer) clearTimeout(timer);
    retryTimers.current.delete(id);
    const spinnerTimer = spinnerTimers.current.get(id);
    if (spinnerTimer) clearTimeout(spinnerTimer);
    spinnerTimers.current.delete(id);
    setBufferingId(current => current === id ? null : current);
  };

  // Some mobile browsers emit waiting/stalled while frames are still advancing.
  // Actual playback progress is the reliable signal for hiding the spinner.
  const handleVideoProgress = id => {
    const video = videoRefs.current.get(id);
    if (!video || id !== activeId || video.paused || video.readyState < 2) return;
    const timer = retryTimers.current.get(id);
    if (timer) clearTimeout(timer);
    retryTimers.current.delete(id);
    const spinnerTimer = spinnerTimers.current.get(id);
    if (spinnerTimer) clearTimeout(spinnerTimer);
    spinnerTimers.current.delete(id);
    if (video.currentTime >= 20) retryCounts.current.set(id, 0);
    const frameEntry = frameWatchdogs.current.get(id);
    if (frameEntry) { /* frame callbacks independently verify that pixels are presented */ }
    setBufferingId(current => current === id ? null : current);
    setError(current => current.startsWith('This Reel is taking longer to load.') || current.startsWith('This Reel keeps losing its video stream.') ? '' : current);
  };

  const updateReel = (id, updater) => setReels(old=>old.map(r=>r.id===id?updater(r):r));

  const publishReel = async () => {
    if (!file || uploading) return;
    setUploading(true); setError(''); setNotice('');
    let reelId = null; let path = null;
    try {
      if (!file.type.startsWith('video/')) throw new Error('Choose a video file.');
      if (!['video/mp4','video/webm','video/quicktime'].includes(file.type)) throw new Error('Use an MP4, WebM or MOV video.');
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('Clips must be 50 MB or smaller.');
      const duration = await getVideoDuration(file);
      if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS) throw new Error('Clips must be 10 minutes or shorter.');
      const {data:created,error:createError} = await supabase.from('unitary_reel_containers')
        .insert({user_id:user.id,caption:caption.trim(),status:'AWAITING_UPLOAD'})
        .select('id').single();
      if (createError) throw createError;
      reelId = created.id;
      let uploadFile = file;
      if (selectedFilter !== 'original') {
        setExportProgress(0);
        const filter = REEL_FILTERS.find(item => item.id === selectedFilter);
        uploadFile = await exportFilteredVideo(file, filterAtIntensity(filter, filterIntensity), setExportProgress);
      }
      const mime = uploadFile.type || file.type;
      const ext = mime.includes('webm') ? 'webm' : mime.includes('quicktime') ? 'mov' : 'mp4';
      path = user.id+'/reels/'+reelId+'.'+ext;
      const {error:uploadError} = await supabase.storage.from(BUCKET).upload(path,uploadFile,{
        contentType:mime,cacheControl:'3600',upsert:false
      });
      if (uploadError) throw uploadError;
      const {error:updateError} = await supabase.from('unitary_reel_containers')
        .update({media_path:path,status:'PUBLISHED',published_at:new Date().toISOString()})
        .eq('id',reelId).eq('user_id',user.id);
      if (updateError) throw updateError;
      setComposerOpen(false); setCaption(''); setFile(null); setSelectedFilter('original'); setFilterIntensity(100); setComposerStep('select'); setExportProgress(null);
      if (uploadInput.current) uploadInput.current.value='';
      setNotice('Your Clip is published.');
      await loadReels();
    } catch(e) {
      if (path) await supabase.storage.from(BUCKET).remove([path]);
      if (reelId) await supabase.from('unitary_reel_containers').delete().eq('id',reelId).eq('user_id',user.id);
      setError(e?.message || 'Could not publish this Reel.');
      setExportProgress(null);
    } finally { setUploading(false); }
  };

  const toggleLike = async reel => {
    if (pendingLikeIds.includes(reel.id)) return;
    const already = reel.likes.some(x=>x.user_id===user.id);
    setPendingLikeIds(old=>[...old,reel.id]);
    updateReel(reel.id,r=>({...r,likes:already?r.likes.filter(x=>x.user_id!==user.id):[...r.likes,{reel_id:r.id,user_id:user.id}]}));
    try {
      const result = already
        ? await supabase.from('unitary_reel_likes').delete().eq('reel_id',reel.id).eq('user_id',user.id)
        : await supabase.from('unitary_reel_likes').insert({reel_id:reel.id,user_id:user.id});
      if (result.error) {
        updateReel(reel.id,r=>({...r,likes:reel.likes}));
        setError(result.error.message);
      }
    } catch (e) {
      updateReel(reel.id,r=>({...r,likes:reel.likes}));
      setError(e?.message || 'Could not update this Reel like.');
    } finally {
      setPendingLikeIds(old=>old.filter(id=>id!==reel.id));
    }
  };

  const toggleSave = reel => {
    const next = !reel.saved;
    const updated = next ? [...new Set([...savedIds,reel.id])] : savedIds.filter(id=>id!==reel.id);
    try { window.localStorage.setItem('unitary_saved_reels:'+user.id,JSON.stringify(updated)); }
    catch { setError('This device could not save your Reels list. Check available browser storage.'); return; }
    setSavedIds(updated);
    updateReel(reel.id,r=>({...r,saved:next}));
  };

  const toggleFollow = async reel => {
    const isFollowing = following.includes(reel.user_id);
    setFollowing(old=>isFollowing?old.filter(id=>id!==reel.user_id):[...old,reel.user_id]);
    const result = isFollowing
      ? await supabase.from('follows').delete().eq('follower_id',user.id).eq('following_id',reel.user_id)
      : await supabase.from('follows').insert({follower_id:user.id,following_id:reel.user_id});
    if (result.error) { setFollowing(old=>isFollowing?[...old,reel.user_id]:old.filter(id=>id!==reel.user_id)); setError(result.error.message); }
  };

  const sendComment = async (parentId = null) => {
    const content = (parentId ? replyDraft : commentDraft).trim();
    if (!content || !commentsReel || commentBusy) return;
    setCommentBusy(true); setError('');
    const {data,error:insertError} = await supabase.from('unitary_reel_comments')
      .insert({reel_id:commentsReel.id,user_id:user.id,parent_id:parentId,content})
      .select('id,reel_id,user_id,parent_id,content,created_at').single();
    if (insertError) setError(insertError.message);
    else {
      const {data:me} = await supabase.from('profiles').select('id,username,display_name,avatar_url,avatar_path').eq('id',user.id).maybeSingle();
      updateReel(commentsReel.id,r=>({...r,comments:[...r.comments,{...data,profile:me}]}));
      if(parentId){setReplyDraft('');setReplyParent(null);}else setCommentDraft('');
      setCommentsReel(old=>old?{...old,comments:[...old.comments,{...data,profile:me}]}:old);
    }
    setCommentBusy(false);
  };

  const editReel = async reel => {
    const next = window.prompt('Edit Reel caption', reel.caption || '');
    if (next === null) return;
    const {error:editError} = await supabase.from('unitary_reel_containers')
      .update({caption:next.trim()}).eq('id',reel.id).eq('user_id',user.id);
    if (editError) setError(editError.message);
    else { updateReel(reel.id,r=>({...r,caption:next.trim()})); setNotice('Reel caption updated.'); }
    setMenuReel(null);
  };

  const deleteReel = async reel => {
    if (reel.user_id!==user.id) return;
    if (!window.confirm('Delete this Reel?')) return;
    const {error:deleteError} = await supabase.from('unitary_reel_containers').delete().eq('id',reel.id).eq('user_id',user.id);
    if (deleteError) { setError(deleteError.message); return; }
    if (reel.media_path) await supabase.storage.from(BUCKET).remove([reel.media_path]);
    setReels(old=>old.filter(x=>x.id!==reel.id));
    setMenuReel(null);
    setNotice('Reel deleted.');
  };

  const shareReel = async reel => {
    const url = window.location.origin + '/?reel='+encodeURIComponent(reel.id);
    try {
      if (navigator.share) await navigator.share({title:'Unitary Reel',text:reel.caption||'Watch this Reel on Unitary',url});
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setNotice('Reel link copied.'); }
      else setNotice(url);
    } catch (e) { if (e?.name!=='AbortError') setError('Could not share this Reel.'); }
  };

  const downloadReel = async reel => {
    try {
      const filename = 'Unitary-Reel-' + reel.id + '.mp4';
      // Prepare the attachment URL first. Mobile browsers can discard the
      // original tap's user activation after an async request, so do not
      // simulate a second click with JavaScript. Render a real link instead.
      const { data, error: signedError } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(reel.media_path, 60 * 60, { download: filename });
      if (signedError) throw signedError;
      if (!data?.signedUrl) throw new Error('Could not prepare the Reel download.');
      setDownloadLink({ url: data.signedUrl, filename });
      setNotice('Your Clip is ready. Tap Download now to save the video.');
    } catch (e) {
      setError(e?.message || 'Could not prepare this Reel download. Please try again.');
    } finally {
      setMenuReel(null);
    }
  };

  const filteredReels = useMemo(()=>savedOnly?reels.filter(r=>savedIds.includes(r.id)):reels,[reels,savedIds,savedOnly]);

  useEffect(()=>{
    if (!activeId || !scrollRef.current) return;
    const node = videoRefs.current.get(activeId);
    if (node) node.scrollIntoView({block:'start'});
  },[activeId]);

  return <div className="fixed inset-x-0 top-0 bottom-[66px] lg:bottom-0 z-[25] flex justify-center bg-black text-white">
    <div className="relative flex h-full w-full max-w-[520px] flex-col overflow-hidden border-x border-white/10 bg-black">
      <header className="absolute left-0 right-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 pb-7 pt-4">
        <div className="flex items-center gap-2"><Clapperboard size={19}/><div><h1 className="text-lg font-bold">Clips</h1><p className="text-xs text-white/55">Short videos, filters, editing and entertainment.</p></div></div>
        <div className="flex items-center gap-2">
          <button onClick={()=>setSavedOnly(v=>!v)} className={'rounded-full px-3 py-1.5 text-xs font-semibold '+(savedOnly?'bg-violet-600':'bg-black/40')}>{savedOnly?'Saved':'For you'}</button>
          <button onClick={()=>setComposerOpen(true)} aria-label="Create Reel" className="rounded-full bg-violet-600 p-2"><Plus size={19}/></button>
        </div>
      </header>
      {(error||notice||downloadLink)&&<div className="absolute left-3 right-3 top-16 z-30 rounded-xl border border-white/15 bg-[#160d27]/95 px-3 py-2 text-xs shadow-xl">{error||notice}{downloadLink&&<a href={downloadLink.url} className="ml-2 inline-flex rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white" onClick={()=>{setNotice('');setDownloadLink(null);}}>{'Download now'}</a>}<button onClick={()=>{setError('');setNotice('');setDownloadLink(null);}} className="float-right ml-2">×</button></div>}
      <div ref={scrollRef} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {loading?<div className="flex h-full items-center justify-center gap-2 text-sm text-white/70"><LoaderCircle className="animate-spin"/> Loading Clips…</div>
        :filteredReels.length===0?<div className="flex h-full flex-col items-center justify-center px-8 text-center"><div className="mb-4 rounded-3xl bg-violet-600/20 p-5"><Clapperboard size={34}/></div><h2 className="text-xl font-bold">{savedOnly?'No saved Clips yet':'Your Clips feed is ready'}</h2><p className="mt-2 text-sm leading-6 text-white/60">{savedOnly?'Save Clips to find them here.':'Be the first to share a short video with your community.'}</p>{!savedOnly&&<button onClick={()=>setComposerOpen(true)} className="mt-5 rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold">Create your first Clip</button>}</div>
        :filteredReels.map(reel=><article key={reel.id} className="relative h-full min-h-full snap-start snap-always overflow-hidden bg-black" data-reel-id={reel.id}>
          <video
            ref={node=>{if(node)videoRefs.current.set(reel.id,node);else videoRefs.current.delete(reel.id);}}
            data-reel-id={reel.id}
            src={reel.url}
            poster=""
            playsInline
            loop
            muted={muted}
            preload={activeId===reel.id?'auto':'none'}
            className="absolute inset-0 h-full w-full object-cover"
            onClick={()=>handleVideoTap(reel.id)}
            onLoadStart={()=>{if(activeId===reel.id)setBufferingId(reel.id);}}
            onLoadedMetadata={()=>handleVideoMetadata(reel.id)}
            onWaiting={()=>{if(activeId===reel.id)handleVideoWaiting(reel.id);}}
            onStalled={()=>{if(activeId===reel.id)handleVideoWaiting(reel.id);}}
            onPlaying={()=>handleVideoPlaying(reel.id)}
            onTimeUpdate={()=>handleVideoProgress(reel.id)}
            onError={event=>{const code=event.currentTarget.error?.code;if(code===2){handleVideoWaiting(reel.id);}else{setBufferingId(null);setError(code===3||code===4?'This video format cannot be decoded by this browser. Use an MP4 with H.264 video and AAC audio.':'This Reel could not play. Tap the video to retry.');}}}
          />
          {bufferingId===reel.id&&activeId===reel.id&&<div data-buffering-spinner="true" className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center"><div className="rounded-full bg-black/55 p-3"><LoaderCircle size={30} className="animate-spin"/></div></div>}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30"/>
          <div className="pointer-events-none absolute bottom-4 left-4 z-10 rounded-md bg-black/50 px-2 py-1 text-[10px] font-black tracking-widest text-white/80">UNITARY</div>
          <div className="absolute bottom-5 left-4 right-[76px] z-10">
            <div className="mb-3 flex items-center gap-2">
              <Avatar profile={reel.profile}/>
              <div className="min-w-0"><p className="max-w-[180px] truncate text-sm font-semibold">{reel.profile?.display_name||reel.profile?.full_name||'Unitary member'}</p><p className="text-xs text-white/65">{reel.profile?.username?'@'+reel.profile.username:''}</p></div>
              {reel.user_id!==user.id&&!following.includes(reel.user_id)&&<button onClick={()=>toggleFollow(reel)} aria-label="Follow creator" className="ml-1 flex items-center gap-1 rounded-full border border-white/60 px-2.5 py-1 text-xs font-semibold"><UserPlus size={13}/> Follow</button>}
              
            </div>
            {reel.caption&&<p className="max-h-20 overflow-y-auto whitespace-pre-wrap text-sm leading-5">{reel.caption}</p>}
            <p className="mt-2 text-[10px] text-white/55">{muted?'Tap the video for sound':'Sound on · Tap video to mute'}</p>
          </div>
          <div className="absolute bottom-24 right-3 z-10 flex flex-col items-center gap-5">
            <button onClick={()=>toggleLike(reel)} disabled={pendingLikeIds.includes(reel.id)} aria-pressed={reel.likes.some(x=>x.user_id===user.id)} aria-label="Like Reel" className={'flex flex-col items-center gap-1 '+(reel.likes.some(x=>x.user_id===user.id)?'text-pink-400':'text-white')}><Heart size={28} fill={reel.likes.some(x=>x.user_id===user.id)?'currentColor':'none'}/><span className="text-[11px]">{reel.likes.length}</span></button>
            <button onClick={()=>{setCommentsReel(reel);setCommentDraft('');}} aria-label="Comments" className="flex flex-col items-center gap-1"><MessageCircle size={27}/><span className="text-[11px]">{reel.comments.length}</span></button>
            <button onClick={()=>toggleSave(reel)} aria-label="Save Reel" className={'flex flex-col items-center gap-1 '+(reel.saved?'text-violet-300':'text-white')}><Bookmark size={26} fill={reel.saved?'currentColor':'none'}/><span className="text-[11px]">Save</span></button>
            <button onClick={()=>shareReel(reel)} aria-label="Share Reel"><Share2 size={25}/></button>
            <button onClick={()=>setMenuReel(reel)} aria-label="More Reel options"><MoreHorizontal size={27}/></button>
          </div>
        </article>)}
      </div>
      {composerOpen&&<div className="absolute inset-0 z-40 flex items-end justify-center bg-black/85 p-3 sm:items-center">
        <div className="max-h-[92%] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#120a24] p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-bold">Create a Clip</h2><p className="text-[11px] text-white/50">Edit your video before sharing</p></div><button onClick={()=>{if(uploading)return;setComposerOpen(false);setFile(null);setCaption('');setSelectedFilter('original');setComposerStep('select');}} aria-label="Close"><X/></button></div>
          {!file&&<><p className="mb-3 text-xs text-white/60">Choose a vertical video. MP4, WebM or MOV · up to 50 MB · maximum 10 minutes.</p><input ref={uploadInput} type="file" accept="video/mp4,video/webm,video/quicktime" className="block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:text-white" onChange={e=>{setFile(e.target.files?.[0]||null);setComposerStep('edit');}}/></>}
          {file&&<><div className="relative mt-2 overflow-hidden rounded-2xl bg-black"><video key={file.name+file.size} src={previewUrl} controls playsInline className="max-h-[42vh] w-full object-contain" style={{filter:filterAtIntensity(REEL_FILTERS.find(item=>item.id===selectedFilter),filterIntensity)}}/><div className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-1 text-[10px] font-semibold">PREVIEW</div></div>
            <div className="mt-4 flex items-center justify-between"><h3 className="text-sm font-bold">Filters</h3><span className="text-[11px] text-white/50">{REEL_FILTERS.find(item=>item.id===selectedFilter)?.name||'Original'}</span></div>
            <div className="mt-3 flex gap-3 overflow-x-auto pb-2">{REEL_FILTERS.map(filter=><button key={filter.id} type="button" onClick={()=>setSelectedFilter(filter.id)} aria-pressed={selectedFilter===filter.id} className={'min-w-[68px] rounded-xl p-1 text-center '+(selectedFilter===filter.id?'bg-violet-600 ring-2 ring-violet-300':'bg-white/5')}><span className="mx-auto block h-16 w-16 overflow-hidden rounded-lg bg-gradient-to-br from-amber-300/70 via-fuchsia-500/40 to-sky-400/50"><video src={previewUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" style={{filter:filterAtIntensity(filter,100)}}/></span><span className="mt-1 block text-[10px] font-semibold">{filter.name}</span></button>)}</div>
            {selectedFilter!=='original'&&<label className="mt-3 block text-xs text-white/70">Filter intensity <span className="float-right font-semibold text-white">{filterIntensity}%</span><input type="range" min="0" max="100" value={filterIntensity} onChange={e=>setFilterIntensity(Number(e.target.value))} className="mt-2 w-full accent-violet-500"/></label>}
            <p className="mt-2 text-[11px] text-white/45">{file.name} · {(file.size/1024/1024).toFixed(1)} MB</p>
            <div className="mt-4 flex gap-2"><button type="button" onClick={()=>{setFile(null);setSelectedFilter('original');setComposerStep('select');if(uploadInput.current)uploadInput.current.value='';}} disabled={uploading} className="rounded-xl border border-white/15 px-4 py-3 text-sm">Change video</button><button type="button" onClick={()=>setComposerStep('caption')} className="flex-1 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold">Next</button></div>
          </>}
          {file&&composerStep==='caption'&&<div className="mt-4"><label className="mb-2 block text-sm font-semibold">Caption</label><textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={1500} rows={3} placeholder="Write a caption…" className="w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm outline-none placeholder:text-white/35"/><button type="button" onClick={()=>setComposerStep('edit')} className="mt-2 text-xs text-violet-200">Back to editing</button></div>}
          {exportProgress!==null&&<div className="mt-3"><div className="mb-1 flex justify-between text-xs text-white/60"><span>Applying filter and preparing video…</span><span>{exportProgress}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-500" style={{width:exportProgress+'%'}}/></div></div>}
          <button onClick={publishReel} disabled={!file||uploading||composerStep!=='caption'} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold disabled:opacity-50">{uploading?<><LoaderCircle className="animate-spin" size={17}/>{exportProgress!==null?'Processing video…':'Uploading Reel…'}</>:'Share Reel'}</button>
        </div>
      </div>}{commentsReel&&<div className="absolute inset-0 z-40 flex items-end justify-center bg-black/65">
        <section className="max-h-[75%] w-full rounded-t-3xl border border-white/10 bg-[#120a24] p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Comments · {commentsReel.comments.length}</h2><button onClick={()=>setCommentsReel(null)} aria-label="Close comments"><X/></button></div>
          <div className="max-h-[48vh] space-y-3 overflow-y-auto pb-3">{commentsReel.comments.filter(c=>!c.parent_id).map(c=><div key={c.id} className="text-sm"><p><span className="font-semibold text-violet-200">{c.profile?.username?'@'+c.profile.username:'Member'} </span><span>{c.content}</span></p><button onClick={()=>{setReplyParent(c.id);setReplyDraft('');}} className="mt-1 text-[11px] text-violet-200/75">Reply</button>{commentsReel.comments.filter(r=>r.parent_id===c.id).map(r=><p key={r.id} className="ml-4 mt-1 border-l border-white/15 pl-2 text-xs"><span className="font-semibold text-violet-200">{r.profile?.username?'@'+r.profile.username:'Member'} </span>{r.content}</p>)}{replyParent===c.id&&<form onSubmit={e=>{e.preventDefault();sendComment(c.id);}} className="ml-4 mt-2 flex gap-2"><input value={replyDraft} onChange={e=>setReplyDraft(e.target.value)} maxLength={1000} placeholder="Write a reply…" className="min-w-0 flex-1 rounded-full border border-white/15 bg-black/30 px-3 py-2 text-xs"/><button disabled={commentBusy||!replyDraft.trim()} className="rounded-full bg-violet-600 px-3 text-xs">Send</button></form>}</div>)}{!commentsReel.comments.length&&<p className="py-8 text-center text-sm text-white/50">No comments yet. Start the conversation.</p>}</div>
          <form onSubmit={e=>{e.preventDefault();sendComment();}} className="flex gap-2 border-t border-white/10 pt-3"><input value={commentDraft} onChange={e=>setCommentDraft(e.target.value)} maxLength={1000} placeholder="Add a comment…" className="min-w-0 flex-1 rounded-full border border-white/15 bg-black/30 px-4 py-3 text-sm outline-none"/><button disabled={commentBusy||!commentDraft.trim()} aria-label="Send comment" className="rounded-full bg-violet-600 p-3 disabled:opacity-40">{commentBusy?<LoaderCircle className="animate-spin" size={17}/>:<Send size={17}/>}</button></form>
        </section>
      </div>}
      {menuReel&&<div className="absolute inset-0 z-40 flex items-end justify-center bg-black/65" onClick={()=>setMenuReel(null)}>
        <div className="w-full rounded-t-3xl border border-white/10 bg-[#120a24] p-4" onClick={e=>e.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Reel options</h2><button onClick={()=>setMenuReel(null)}><X/></button></div>
          <button onClick={()=>downloadReel(menuReel)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-white/5"><Download size={18}/> Download Reel</button>
          {menuReel.user_id===user.id&&<button onClick={()=>editReel(menuReel)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-white/5"><Clapperboard size={18}/> Edit caption</button>}
          {menuReel.user_id===user.id&&<button onClick={()=>deleteReel(menuReel)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-rose-300 hover:bg-white/5"><Trash2 size={18}/> Delete Reel</button>}
          {menuReel.user_id!==user.id&&<button onClick={async()=>{const choice=window.prompt('Report reason: spam, bullying, inappropriate, misinformation, or other','inappropriate');if(!choice){setMenuReel(null);return;}const reason=choice.trim().toLowerCase();if(!['spam','bullying','inappropriate','misinformation','other'].includes(reason)){setError('Choose one of the listed report reasons.');return;}const result=await supabase.from('unitary_reel_reports').insert({reel_id:menuReel.id,reporter_id:user.id,reason});if(result.error)setError(result.error.code==='23505'?'You have already reported this Reel.':result.error.message);else setNotice('Report submitted. Thank you for helping keep Unitary safe.');setMenuReel(null);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-white/5"><Flag size={18}/> Report Reel</button>}
        </div>
      </div>}
    </div>
  </div>;
}
