import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { Heart, MessageCircle, Bookmark, Share2, MoreHorizontal, Plus, X, Volume2, VolumeX, Trash2, Send, UserPlus, Check, LoaderCircle, Download, Flag, Clapperboard, Play } from 'lucide-react';

const BUCKET = 'post-media';
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_SECONDS = 90;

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
  const videoRefs = useRef(new Map());
  const retryTimers = useRef(new Map());
  const retryCounts = useRef(new Map());
  const scrollRef = useRef(null);
  const uploadInput = useRef(null);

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
      setError(e?.message || 'Could not load Reels.');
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
    setBufferingId(id);
    const existing = retryTimers.current.get(id);
    if (existing) clearTimeout(existing);
    // Let the browser continue its existing stream request. Replacing the
    // signed URL during ordinary mobile buffering resets the video element
    // and can cause the same short-play / spinner cycle again.
    const timer = setTimeout(() => {
      const current = videoRefs.current.get(id);
      if (!current || id !== activeId) return;
      if (!current.paused && current.readyState >= 2) {
        setBufferingId(value => value === id ? null : value);
      } else if (current.readyState < 2) {
        setError('This Reel is taking longer to load. Keep the connection steady; playback will resume when more video data arrives.');
      }
      retryTimers.current.delete(id);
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

  const handleVideoPlaying = id => {
    const timer = retryTimers.current.get(id);
    if (timer) clearTimeout(timer);
    retryTimers.current.delete(id);
    retryCounts.current.set(id, 0);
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
    setBufferingId(current => current === id ? null : current);
    setError(current => current.startsWith('This Reel is taking longer to load.') ? '' : current);
  };

  const updateReel = (id, updater) => setReels(old=>old.map(r=>r.id===id?updater(r):r));

  const publishReel = async () => {
    if (!file || uploading) return;
    setUploading(true); setError(''); setNotice('');
    let reelId = null; let path = null;
    try {
      if (!file.type.startsWith('video/')) throw new Error('Choose a video file.');
      if (!['video/mp4','video/webm','video/quicktime'].includes(file.type)) throw new Error('Use an MP4, WebM or MOV video.');
      if (file.size > MAX_BYTES) throw new Error('Reels must be 25 MB or smaller.');
      const duration = await getVideoDuration(file);
      if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS) throw new Error('Reels must be 90 seconds or shorter.');
      const {data:created,error:createError} = await supabase.from('unitary_reel_containers')
        .insert({user_id:user.id,caption:caption.trim(),status:'AWAITING_UPLOAD'})
        .select('id').single();
      if (createError) throw createError;
      reelId = created.id;
      const ext = file.type==='video/quicktime'?'mov':file.type==='video/webm'?'webm':'mp4';
      path = user.id+'/reels/'+reelId+'.'+ext;
      const {error:uploadError} = await supabase.storage.from(BUCKET).upload(path,file,{
        contentType:file.type,cacheControl:'3600',upsert:false
      });
      if (uploadError) throw uploadError;
      const {error:updateError} = await supabase.from('unitary_reel_containers')
        .update({media_path:path,status:'PUBLISHED',published_at:new Date().toISOString()})
        .eq('id',reelId).eq('user_id',user.id);
      if (updateError) throw updateError;
      setComposerOpen(false); setCaption(''); setFile(null);
      if (uploadInput.current) uploadInput.current.value='';
      setNotice('Your Reel is published.');
      await loadReels();
    } catch(e) {
      if (path) await supabase.storage.from(BUCKET).remove([path]);
      if (reelId) await supabase.from('unitary_reel_containers').delete().eq('id',reelId).eq('user_id',user.id);
      setError(e?.message || 'Could not publish this Reel.');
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
    let source = null;
    try {
      if (typeof MediaRecorder !== 'undefined' && HTMLCanvasElement.prototype.captureStream) {
        source = document.createElement('video');
        source.crossOrigin = 'anonymous';
        source.src = reel.url;
        source.playsInline = true;
        source.preload = 'auto';
        await new Promise((resolve,reject)=>{
          source.onloadedmetadata=resolve;
          source.onerror=()=>reject(new Error('Could not prepare this video for watermarking.'));
          source.load();
        });
        const canvas=document.createElement('canvas');
        canvas.width=source.videoWidth||720;
        canvas.height=source.videoHeight||1280;
        const context=canvas.getContext('2d');
        const stream=canvas.captureStream(24);
        const audioStream=source.captureStream?.()||source.mozCaptureStream?.();
        audioStream?.getAudioTracks().forEach(track=>stream.addTrack(track));
        const mimeType=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
        if(mimeType){
          const recorder=new MediaRecorder(stream,{mimeType});
          const chunks=[];
          const stopped=new Promise(resolve=>{
            recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
            recorder.onstop=()=>resolve();
          });
          const draw=()=>{
            if(!source||source.ended)return;
            context.drawImage(source,0,0,canvas.width,canvas.height);
            const fontSize=Math.max(18,Math.round(canvas.width*0.045));
            context.font='900 '+fontSize+'px Arial';
            context.textAlign='left';
            context.fillStyle='rgba(0,0,0,0.45)';
            context.fillText('UNITARY',canvas.width*0.045+2,canvas.height*0.94+2);
            context.fillStyle='rgba(255,255,255,0.9)';
            context.fillText('UNITARY',canvas.width*0.045,canvas.height*0.94);
            requestAnimationFrame(draw);
          };
          recorder.start(250);
          await source.play();
          draw();
          await new Promise(resolve=>{source.onended=resolve;source.onerror=resolve;});
          if(recorder.state!=='inactive')recorder.stop();
          await stopped;
          const watermarked=new Blob(chunks,{type:mimeType});
          if(watermarked.size){
            const url=URL.createObjectURL(watermarked);
            const a=document.createElement('a');a.href=url;a.download='Unitary-Reel-'+reel.id+'.webm';
            document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
            setNotice('Downloaded with the Unitary watermark.');
            return;
          }
        }
      }
      const response=await fetch(reel.url);
      if(!response.ok)throw new Error('Download failed.');
      const blob=await response.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download='Unitary-Reel-'+reel.id+'.'+(blob.type.includes('webm')?'webm':blob.type.includes('quicktime')?'mov':'mp4');
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      setNotice('Downloaded the original video. This browser could not embed the Unitary watermark.');
    } catch(e) {
      try {
        const response=await fetch(reel.url);
        if(!response.ok)throw e;
        const blob=await response.blob();const url=URL.createObjectURL(blob);
        const a=document.createElement('a');a.href=url;a.download='Unitary-Reel-'+reel.id+'.mp4';
        document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        setNotice('Downloaded the original video; watermarking was not supported on this device.');
      } catch { setError(e?.message||'Could not download this Reel.'); }
    } finally {
      if(source){source.pause();source.removeAttribute('src');source.load();}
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
        <div className="flex items-center gap-2"><Clapperboard size={19}/><h1 className="text-lg font-bold">Reels</h1></div>
        <div className="flex items-center gap-2">
          <button onClick={()=>setSavedOnly(v=>!v)} className={'rounded-full px-3 py-1.5 text-xs font-semibold '+(savedOnly?'bg-violet-600':'bg-black/40')}>{savedOnly?'Saved':'For you'}</button>
          <button onClick={()=>setComposerOpen(true)} aria-label="Create Reel" className="rounded-full bg-violet-600 p-2"><Plus size={19}/></button>
        </div>
      </header>
      {(error||notice)&&<div className="absolute left-3 right-3 top-16 z-30 rounded-xl border border-white/15 bg-[#160d27]/95 px-3 py-2 text-xs shadow-xl">{error||notice}<button onClick={()=>{setError('');setNotice('');}} className="float-right ml-2">×</button></div>}
      <div ref={scrollRef} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {loading?<div className="flex h-full items-center justify-center gap-2 text-sm text-white/70"><LoaderCircle className="animate-spin"/> Loading Reels…</div>
        :filteredReels.length===0?<div className="flex h-full flex-col items-center justify-center px-8 text-center"><div className="mb-4 rounded-3xl bg-violet-600/20 p-5"><Clapperboard size={34}/></div><h2 className="text-xl font-bold">{savedOnly?'No saved Reels yet':'Your Reels feed is ready'}</h2><p className="mt-2 text-sm leading-6 text-white/60">{savedOnly?'Save Reels to find them here.':'Be the first to share a short video with your community.'}</p>{!savedOnly&&<button onClick={()=>setComposerOpen(true)} className="mt-5 rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold">Create your first Reel</button>}</div>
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
            onClick={()=>setMuted(v=>!v)}
            onLoadStart={()=>{if(activeId===reel.id)setBufferingId(reel.id);}}
            onLoadedMetadata={()=>handleVideoMetadata(reel.id)}
            onWaiting={()=>{if(activeId===reel.id)handleVideoWaiting(reel.id);}}
            onStalled={()=>{if(activeId===reel.id)handleVideoWaiting(reel.id);}}
            onPlaying={()=>handleVideoPlaying(reel.id)}
            onTimeUpdate={()=>handleVideoProgress(reel.id)}
            onCanPlay={()=>setBufferingId(current=>current===reel.id?null:current)}
            onError={event=>{const code=event.currentTarget.error?.code;if(code===2){handleVideoWaiting(reel.id);}else{setBufferingId(null);setError(code===3||code===4?'This video format cannot be decoded by this browser. Use an MP4 with H.264 video and AAC audio.':'This Reel could not play. Tap the video to retry.');}}}
          />
          {bufferingId===reel.id&&activeId===reel.id&&<div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center"><div className="rounded-full bg-black/55 p-3"><LoaderCircle size={30} className="animate-spin"/></div></div>}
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
      {composerOpen&&<div className="absolute inset-0 z-40 flex items-end justify-center bg-black/80 p-3 sm:items-center">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#120a24] p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Create a Reel</h2><button onClick={()=>{setComposerOpen(false);setFile(null);setCaption('');}} aria-label="Close"><X/></button></div>
          <p className="mb-3 text-xs text-white/60">Upload a vertical short video. MP4, WebM or MOV · up to 25 MB · maximum 90 seconds.</p>
          <input ref={uploadInput} type="file" accept="video/mp4,video/webm,video/quicktime" className="block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:text-white" onChange={e=>setFile(e.target.files?.[0]||null)}/>
          {file&&<p className="mt-2 text-xs text-emerald-200">{file.name} · {(file.size/1024/1024).toFixed(1)} MB</p>}
          <textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={1500} rows={3} placeholder="Write a caption…" className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm outline-none placeholder:text-white/35"/>
          <button onClick={publishReel} disabled={!file||uploading} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold disabled:opacity-50">{uploading?<><LoaderCircle className="animate-spin" size={17}/> Uploading Reel…</>:'Publish Reel'}</button>
        </div>
      </div>}
      {commentsReel&&<div className="absolute inset-0 z-40 flex items-end justify-center bg-black/65">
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
