import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera, Plus, X, ChevronLeft, ChevronRight, Send, Eye, Trash2, Image as ImageIcon,
  Type, Smile, Crop, PenLine, Undo2, Users, LoaderCircle, Heart, Video, RotateCw,
  Flashlight, Check, RefreshCw, Play, Pause
} from 'lucide-react';
import { supabase } from './supabaseClient.js';

// Unitary Memos: audience-controlled 24-hour updates.
const BUCKET = 'status';
const MAX_BYTES = 16 * 1024 * 1024;
const COLORS = ['#6d28d9','#0f766e','#be123c','#1d4ed8','#b45309','#111827','#db2777','#15803d'];
const EMOJIS = ['❤️','😂','🔥','😍','👏','✨','🥳','👍'];
const ago = value => {
  const s = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return Math.floor(s / 60) + ' minutes ago';
  if (s < 86400) return Math.floor(s / 3600) + ' hours ago';
  return Math.floor(s / 86400) + ' days ago';
};
const displayName = p => p?.display_name || p?.full_name || (p?.username ? '@' + p.username : 'Unitary member');
const avatar = p => p?.avatar_url || '';
const urlFor = (path, seconds = 3600) => path
  ? supabase.storage.from(BUCKET).createSignedUrl(path, seconds).then(({data,error}) => {
      if (error) throw error;
      return data.signedUrl;
    })
  : Promise.resolve('');

function getStorageContentType(file) {
  const declared = (file?.type || '').toLowerCase().split(';')[0].trim();
  if (declared && declared !== 'application/octet-stream' && declared !== 'binary/octet-stream') return declared;
  const ext = (file?.name || '').split('.').pop()?.toLowerCase();
  const byExtension = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp',
    mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', weba: 'audio/webm'
  };
  const resolved = byExtension[ext];
  if (!resolved) throw new Error('This file has an unknown media type. Choose a supported photo, video or audio file.');
  return resolved;
}

async function uploadStorageFile(path, file, onProgress = () => {}) {
  const contentType = getStorageContentType(file);
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data?.session?.access_token;
  if (!token) throw new Error('Your session expired. Sign in again and retry the Memo.');
  const baseUrl = supabase.supabaseUrl;
  const apiKey = supabase.supabaseKey;
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${baseUrl}/storage/v1/object/${BUCKET}/${encodedPath}`);
    xhr.setRequestHeader('apikey', apiKey);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('Cache-Control', 'max-age=86400');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(event.loaded, event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(file.size, file.size);
        resolve();
        return;
      }
      let message = `Storage upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText);
        message = body.message || body.error || message;
      } catch {}
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('Network error while uploading your Memo. Retry when the connection is available.'));
    xhr.onabort = () => reject(new Error('Memo upload was interrupted. You can retry it.'));
    xhr.send(file);
  });
}

async function loadFfmpeg() {
  const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')
  ]);
  const ff = new FFmpeg();
  const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
  await ff.load({
    coreURL: await toBlobURL(base + '/ffmpeg-core.js', 'text/javascript'),
    wasmURL: await toBlobURL(base + '/ffmpeg-core.wasm', 'application/wasm')
  });
  return ff;
}
async function compressPhoto(file, crop = null) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  if (crop?.enabled) {
    canvas.width = 1080; canvas.height = 1920;
    const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height) * Math.max(1, crop.zoom || 1);
    const width = bitmap.width * scale, height = bitmap.height * scale;
    const x = (canvas.width - width) * Math.max(0, Math.min(1, (crop.x ?? 50) / 100));
    const y = (canvas.height - height) * Math.max(0, Math.min(1, (crop.y ?? 50) / 100));
    canvas.getContext('2d').drawImage(bitmap, x, y, width, height);
  } else {
    const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) return reject(new Error('Could not process this photo.'));
    resolve(new File([blob], 'media.jpg', { type: 'image/jpeg' }));
  }, 'image/jpeg', 0.84));
}

async function createVideoFilmstrip(file, duration) {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('Could not preview this video.'));
    });
    const frames = [];
    const count = 7;
    for (let i = 0; i < count; i += 1) {
      const time = Math.min(Math.max(0, duration - 0.08), duration * (i / (count - 1)));
      await new Promise(resolve => {
        const done = () => { video.onseeked = null; video.onerror = null; video.onloadeddata = null; resolve(); };
        if (i === 0 && video.readyState < 2) {
          video.onloadeddata = done;
          video.onerror = done;
          return;
        }
        if (Math.abs((video.currentTime || 0) - time) < 0.01 && video.readyState >= 2) return done();
        video.onseeked = done;
        video.onerror = done;
        try { video.currentTime = time; } catch { done(); }
      });
      if (!video.videoWidth || !video.videoHeight) continue;
      const canvas = document.createElement('canvas');
      canvas.width = 120; canvas.height = 120;
      const scale = Math.max(120 / video.videoWidth, 120 / video.videoHeight);
      const width = video.videoWidth * scale, height = video.videoHeight * scale;
      canvas.getContext('2d').drawImage(video, (120-width)/2, (120-height)/2, width, height);
      frames.push(canvas.toDataURL('image/jpeg', 0.58));
    }
    return frames;
  } finally {
    video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url);
  }
}

function Avatar({ profile, size = 'h-12 w-12' }) {
  const name = displayName(profile);
  return avatar(profile)
    ? <img src={avatar(profile)} alt="" className={size + ' rounded-full border border-white/15 object-cover'} />
    : <div className={size + ' flex shrink-0 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/25 font-semibold text-white'}>{name.slice(0,1).toUpperCase()}</div>;
}

export default function Memos({ user, active = true }) {
  const [rows,setRows] = useState([]);
  const [contacts,setContacts] = useState([]);
  const [viewed,setViewed] = useState(new Set());
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [screen,setScreen] = useState('list');
  const [step,setStep] = useState('capture');
  const [file,setFile] = useState(null);
  const [audioFile,setAudioFile] = useState(null);
  const [mediaKind,setMediaKind] = useState('photo');
  const [preview,setPreview] = useState('');
  const [text,setText] = useState('');
  const [caption,setCaption] = useState('');
  const [background,setBackground] = useState(COLORS[0]);
  const [font,setFont] = useState('sans');
  const [overlays,setOverlays] = useState([]);
  const [audience,setAudience] = useState('contacts');
  const [audienceIds,setAudienceIds] = useState([]);
  const [audienceOpen,setAudienceOpen] = useState(false);
  const [selectedContact,setSelectedContact] = useState(null);
  const [viewerIndex,setViewerIndex] = useState(0);
  const [partIndex,setPartIndex] = useState(0);
  const [paused,setPaused] = useState(false);
  const [progress,setProgress] = useState(0);
  const [myStatus,setMyStatus] = useState(false);
  const [viewers,setViewers] = useState([]);
  const [viewerListOpen,setViewerListOpen] = useState(false);
  const [reply,setReply] = useState('');
  const [uploading,setUploading] = useState(false);
  const [uploadProgress,setUploadProgress] = useState(0);
  const [retryData,setRetryData] = useState(null);
  const [cameraOn,setCameraOn] = useState(false);
  const [cameraFacing,setCameraFacing] = useState('environment');
  const [flash,setFlash] = useState(false);
  const [recording,setRecording] = useState(false);
  const [galleryOpen,setGalleryOpen] = useState(false);
  const [galleryFiles,setGalleryFiles] = useState([]);
  const [selectedGalleryKeys,setSelectedGalleryKeys] = useState([]);
  const [batchFiles,setBatchFiles] = useState([]);
  const [galleryDurations,setGalleryDurations] = useState({});
  const [trimStart,setTrimStart] = useState(0);
  const [trimEnd,setTrimEnd] = useState(60);
  const [videoDuration,setVideoDuration] = useState(60);
  const [filmstrip,setFilmstrip] = useState([]);
  const [penColor,setPenColor] = useState('#ffffff');
  const [cropMode,setCropMode] = useState(false);
  const [cropZoom,setCropZoom] = useState(1);
  const [cropX,setCropX] = useState(50);
  const [cropY,setCropY] = useState(50);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const videoRef = useRef(null);
  const viewerVideoRef = useRef(null);
  const cameraRef = useRef(null);
  const holdTimerRef = useRef(null);
  const pointerStartRef = useRef(null);
  const timerRef = useRef(null);
  const startAtRef = useRef(0);
  const progressFrameRef = useRef(null);
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const recordingGestureRef = useRef(false);
  const drawPathsRef = useRef([]);
  const [drawPaths,setDrawPaths] = useState([]);
  const [draftError,setDraftError] = useState('');

  const load = useCallback(async () => {
    if (!user?.id || !supabase) return;
    setLoading(true); setError('');
    try {
      const now = new Date().toISOString();
      const [statusResult, followResult, viewResult] = await Promise.all([
        supabase.from('statuses').select('*').gt('expires_at',now).order('created_at',{ascending:true}).limit(250),
        supabase.from('follows').select('following_id').eq('follower_id',user.id),
        supabase.from('status_views').select('status_id').eq('viewer_id',user.id)
      ]);
      if (statusResult.error) throw statusResult.error;
      if (followResult.error) throw followResult.error;
      if (viewResult.error) throw viewResult.error;
      const statusRows = statusResult.data || [];
      const ids = [...new Set(statusRows.map(r=>r.user_id))];
      const contactIds = [...new Set((followResult.data||[]).map(r=>r.following_id))];
      const profileIds = [...new Set([...ids,...contactIds,user.id])];
      const [profileResult] = await Promise.all([
        profileIds.length ? supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').in('id',profileIds) : Promise.resolve({data:[],error:null})
      ]);
      if (profileResult.error) throw profileResult.error;
      const profiles = new Map((profileResult.data||[]).map(p=>[p.id,p]));
      const signed = await Promise.all(statusRows.map(async r => ({
        ...r,
        profile: profiles.get(r.user_id) || (r.user_id === user.id ? {id:user.id,username:user.user_metadata?.username,display_name:user.user_metadata?.display_name || user.email?.split('@')[0]} : null),
        mediaSigned: await urlFor(r.media_url),
        posterSigned: await urlFor(r.thumbnail_url),
        audioSigned: await urlFor(r.audio_url)
      })));
      setRows(signed);
      setContacts(contactIds.map(id=>profiles.get(id)).filter(Boolean));
      setViewed(new Set((viewResult.data||[]).map(v=>v.status_id)));
    } catch (e) {
      setError(e?.message || 'Could not load Memos.');
    } finally { setLoading(false); }
  },[user?.id]);

  useEffect(() => { if (active) load(); },[active,load]);
  useEffect(() => {
    if(!cameraOn || !streamRef.current || !cameraRef.current) return;
    cameraRef.current.srcObject=streamRef.current;
    cameraRef.current.play().catch(()=>{});
  },[cameraOn,screen,step]);
  useEffect(() => { if(cameraOn) openCamera(); },[cameraFacing]);
  useEffect(() => {
    if (!user?.id) return undefined;
    const ch = supabase.channel('unitary-memos-'+user.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'statuses'},()=>{ if(active) load(); })
      .on('postgres_changes',{event:'*',schema:'public',table:'status_views'},()=>{ if(active) load(); })
      .subscribe();
    return () => supabase.removeChannel(ch);
  },[active,load,user?.id]);

  const galleryPreviews = useMemo(() => galleryFiles.map((file,index)=>({file,index,key:file.name+'-'+file.size+'-'+index,url:file.type.startsWith('audio/')?'':URL.createObjectURL(file)})),[galleryFiles]);
  useEffect(()=>()=>galleryPreviews.forEach(item=>{if(item.url)URL.revokeObjectURL(item.url);}),[galleryPreviews]);

  const grouped = useMemo(() => {
    const map = new Map();
    rows.forEach(r => {
      const group = map.get(r.user_id) || { user_id:r.user_id, profile:r.profile, items:[] };
      group.items.push(r); map.set(r.user_id,group);
    });
    return [...map.values()].sort((a,b) => {
      if (a.user_id === user.id) return -1;
      if (b.user_id === user.id) return 1;
      const au = a.items.some(x=>!viewed.has(x.id));
      const bu = b.items.some(x=>!viewed.has(x.id));
      if (au !== bu) return au ? -1 : 1;
      return new Date(b.items[b.items.length-1].created_at)-new Date(a.items[a.items.length-1].created_at);
    });
  },[rows,viewed,user.id]);
  const mine = rows.filter(r=>r.user_id===user.id);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t=>t.stop());
    streamRef.current = null; setCameraOn(false);
  },[]);
  const openCamera = async () => {
    setError('');
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:cameraFacing},audio:true});
      streamRef.current = stream;
      if (cameraRef.current) { cameraRef.current.srcObject = stream; await cameraRef.current.play().catch(()=>{}); }
      setCameraOn(true);
    } catch (e) {
      setError('Camera access is unavailable. You can choose a photo or video from your gallery instead.');
    }
  };
  useEffect(()=>{if(!active&&cameraOn)stopCamera();},[active,cameraOn,stopCamera]);
  useEffect(()=>()=>{ stopCamera(); clearTimeout(holdTimerRef.current); clearTimeout(timerRef.current); cancelAnimationFrame(progressFrameRef.current); },[stopCamera]);

  const chooseFile = async (f, batch=[]) => {
    if (!f) return;
    setDraftError(''); setError('');
    if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) return setDraftError('Choose a photo or video.');
    if (f.type.startsWith('video/')) {
      const objectUrl = URL.createObjectURL(f);
      const v = document.createElement('video');
      v.preload = 'metadata'; v.src = objectUrl;
      await new Promise(resolve=>{v.onloadedmetadata=resolve;v.onerror=resolve;});
      const duration = Number.isFinite(v.duration) ? v.duration : 0;
      URL.revokeObjectURL(objectUrl);
      setVideoDuration(Math.max(1,duration)); setTrimStart(0); setTrimEnd(Math.min(60,Math.max(1,duration)));
      setFilmstrip(await createVideoFilmstrip(f, duration).catch(() => []));
      if(duration>60) setNotice('Video will be posted as '+Math.ceil(duration/60)+' statuses.');
      setMediaKind('video');
    } else { setMediaKind('photo'); setFilmstrip([]); }
    setCropMode(false); setCropZoom(1); setCropX(50); setCropY(50);
    setFile(f);setBatchFiles(batch);setAudioFile(batch.find(x=>x.type.startsWith('audio/'))||null);setGalleryFiles([]);setSelectedGalleryKeys([]);setGalleryOpen(false);
    const p = URL.createObjectURL(f); setPreview(p);
    setStep('edit'); setScreen('compose'); stopCamera();
  };
  const chooseGallery = e => {
    const fs = Array.from(e.target.files||[]).filter(f=>f.type.startsWith('image/')||f.type.startsWith('video/')||f.type.startsWith('audio/'));
    const visual=fs.find(f=>f.type.startsWith('image/')||f.type.startsWith('video/'));
    setGalleryFiles(fs);setSelectedGalleryKeys(fs.map((f,i)=>f.name+'-'+f.size+'-'+i));setGalleryDurations({});
    if(fs.length>1) setGalleryOpen(true);
    else if(visual) chooseFile(visual,fs);
    e.target.value='';
  };

  const capturePhoto = async () => {
    const video = cameraRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width=video.videoWidth; canvas.height=video.videoHeight;
    canvas.getContext('2d').drawImage(video,0,0);
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
    if (blob) chooseFile(new File([blob],'camera.jpg',{type:'image/jpeg'}));
  };
  const startRecording = () => {
    if (!streamRef.current || recording) return;
    chunksRef.current=[];
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : '';
    const recorder = new MediaRecorder(streamRef.current,mime?{mimeType:mime}:undefined);
    recorderRef.current=recorder;
    recorder.ondataavailable=e=>{if(e.data?.size)chunksRef.current.push(e.data);};
    recorder.onstop=()=>{
      const blob=new Blob(chunksRef.current,{type:recorder.mimeType||'video/webm'});
      setRecording(false); stopCamera();
      chooseFile(new File([blob],'camera.webm',{type:blob.type}));
    };
    recorder.start(); setRecording(true);
    holdTimerRef.current=window.setTimeout(()=>{ if(recorder.state==='recording') recorder.stop(); },60000);
  };
  const stopRecording = () => {
    clearTimeout(holdTimerRef.current);
    if(recorderRef.current?.state==='recording') recorderRef.current.stop();
  };

  const addOverlay = kind => {
    const item = {id:crypto.randomUUID(),kind,text:kind==='emoji'?'✨':'Your text',x:50,y:45,size:kind==='emoji'?38:24,color:'#ffffff'};
    setOverlays(old=>[...old,item]);
  };
  const moveOverlay = (id,e) => {
    const rect=e.currentTarget.parentElement.getBoundingClientRect();
    const x=Math.max(4,Math.min(96,((e.clientX-rect.left)/rect.width)*100));
    const y=Math.max(5,Math.min(95,((e.clientY-rect.top)/rect.height)*100));
    setOverlays(old=>old.map(o=>o.id===id?{...o,x,y}:o));
  };
  const undoEdit = () => {
    if (drawPaths.length) setDrawPaths(old=>old.slice(0,-1));
    else setOverlays(old=>old.slice(0,-1));
  };

  const getVideoParts = async source => {
    let ff; let sourceDuration=0;
    try {
      ff=await loadFfmpeg();
      const input='source.'+(source.name.split('.').pop()||'mp4');
      await ff.writeFile(input,new Uint8Array(await source.arrayBuffer()));
      sourceDuration=await new Promise(resolve=>{
        const v=document.createElement('video'); const u=URL.createObjectURL(source);
        v.preload='metadata';v.src=u;v.onloadedmetadata=()=>{URL.revokeObjectURL(u);resolve(v.duration||0);};v.onerror=()=>{URL.revokeObjectURL(u);resolve(0);};
      });
      if (!sourceDuration) throw new Error('Could not read the video duration.');
      const count=Math.ceil(sourceDuration/60);
      const parts=[];
      for(let i=0;i<count;i++){
        const seconds=Math.min(60,sourceDuration-i*60);
        const out='part-'+i+'.mp4';
        const start=mediaKind==='video' && count===1 ? trimStart : i*60;
        const length=count===1 ? Math.min(60,Math.max(1,trimEnd-trimStart)) : seconds;
        const cropFilter = cropMode
          ? `scale=${Math.round(720*cropZoom)}:${Math.round(1280*cropZoom)}:force_original_aspect_ratio=increase,crop=720:1280:(iw-ow)*${cropX/100}:(ih-oh)*${cropY/100}`
          : 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2';
        await ff.exec(['-ss',String(start),'-i',input,'-t',String(length),'-vf',cropFilter,'-c:v','libx264','-b:v','800k','-c:a','aac','-b:a','64k','-movflags','+faststart',out]);
        const data=await ff.readFile(out);
        const videoFile=new File([data],out,{type:'video/mp4'});
        const posterName='poster-'+i+'.jpg';
        await ff.exec(['-ss','0.5','-i',out,'-frames:v','1','-q:v','4',posterName]);
        const posterData=await ff.readFile(posterName);
        parts.push({file:videoFile,poster:new File([posterData],'poster.jpg',{type:'image/jpeg'}),duration:length});
        await ff.deleteFile(out).catch(()=>{});
        await ff.deleteFile(posterName).catch(()=>{});
      }
      await ff.deleteFile(input).catch(()=>{});
      ff.terminate();
      return parts;
    } catch (e) {
      ff?.terminate?.();
      if(source.size>MAX_BYTES) throw new Error('Video processing failed and the original is over 16 MB. Please choose a shorter or smaller video.');
      if(sourceDuration>60) throw new Error('This video is longer than 60 seconds and could not be split on this device. Try a smaller video so Memos can process it.');
      const poster=await new Promise(resolve=>{
        const video=document.createElement('video'); const objectUrl=URL.createObjectURL(source); video.muted=true; video.preload='auto'; video.src=objectUrl;
        video.onloadeddata=()=>{try{video.currentTime=Math.min(.5,Math.max(0,video.duration/2));}catch{URL.revokeObjectURL(objectUrl);resolve(null);}};
        video.onseeked=()=>{const canvas=document.createElement('canvas');canvas.width=video.videoWidth||360;canvas.height=video.videoHeight||640;canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{URL.revokeObjectURL(objectUrl);resolve(blob?new File([blob],'poster.jpg',{type:'image/jpeg'}):null);},'image/jpeg',.8);};
        video.onerror=()=>{URL.revokeObjectURL(objectUrl);resolve(null);};
      });
      return [{file:source,poster,duration:Math.min(60,sourceDuration||trimEnd-trimStart||60)}];
    }
  };

  const makeUploadItems = async draft => {
    const overlays=[...(draft.overlays||[]),...(draft.drawPaths?.length?[{id:'drawing',kind:'drawing',points:draft.drawPaths}]:[])];
    if(draft.mediaKind==='text') return [{kind:'text',text_content:draft.text,caption:draft.caption,background_color:draft.background,font_style:draft.font,overlays,duration:5}];
    const mediaFiles=(draft.batchFiles||[]).filter(f=>f.type.startsWith('image/')||f.type.startsWith('video/'));
    const sources=mediaFiles.length?mediaFiles:[draft.file];
    const items=[];
    for(const source of sources){
      if(source.type.startsWith('image/')){
        const photo=await compressPhoto(source,{enabled:source===draft.file&&draft.cropMode,zoom:draft.cropZoom,x:draft.cropX,y:draft.cropY});
        items.push({kind:'photo',file:photo,caption:draft.caption,overlays,duration:5});
      } else {
        const parts=await getVideoParts(source);
        items.push(...parts.map(p=>({kind:'video',file:p.file,poster:p.poster,caption:draft.caption,overlays,duration:Math.max(1,Math.min(60,Math.round(p.duration)))})));
      }
    }
    const audio=draft.audioFile||(draft.batchFiles||[]).find(f=>f.type.startsWith('audio/'));
    if(audio&&items.length) (items.find(x=>x.kind==='photo')||items[0]).audioFile=audio;
    return items;
  };

  const publish = async draft => {
    if(uploading) return;
    setUploading(true);setUploadProgress(3);setDraftError('');setError('');setNotice('');
    const uploaded=[]; const insertedIds=[];
    try{
      const items=await makeUploadItems(draft);
      if(items.length>1) setNotice('Video will be posted as '+items.length+' statuses.');
      const totalUploadBytes = items.reduce((sum,item)=>sum+(item.file?.size||0)+(item.audioFile?.size||0)+(item.poster?.size||0),0) || 1;
      let completedUploadBytes = 0;
      for(let i=0;i<items.length;i++){
        const item=items[i]; const id=crypto.randomUUID();
        let mediaPath=null,posterPath=null,audioPath=null;
        try{
          if(item.file){
            const ext=item.kind==='photo'?'jpg':(item.file.type==='video/webm'?'webm':item.file.type==='video/quicktime'?'mov':'mp4');
            mediaPath=user.id+'/'+id+'/media.'+ext;
            if(item.file.size>MAX_BYTES) throw new Error('The processed file is over 16 MB. Choose a smaller file.');
            await uploadStorageFile(mediaPath,item.file,(loaded,total)=>{
              const liveBytes = completedUploadBytes + Math.min(loaded,total);
              setUploadProgress(Math.min(96,Math.round(8+(liveBytes/totalUploadBytes)*84)));
            });
            completedUploadBytes += item.file.size;
            uploaded.push(mediaPath);
            if(item.audioFile){
            const audioExt=(item.audioFile.name.split('.').pop()||'mp3').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp3';
            audioPath=user.id+'/'+id+'/audio.'+audioExt;
            if(item.audioFile.size>MAX_BYTES) throw new Error('The audio file is over 16 MB. Choose a shorter or smaller audio file.');
            await uploadStorageFile(audioPath,item.audioFile,(loaded,total)=>{
              const liveBytes=completedUploadBytes+Math.min(loaded,total);
              setUploadProgress(Math.min(96,Math.round(8+(liveBytes/totalUploadBytes)*84)));
            });
            completedUploadBytes+=item.audioFile.size;
            uploaded.push(audioPath);
          }
          if(item.poster){
              posterPath=user.id+'/'+id+'/poster.jpg';
              await uploadStorageFile(posterPath,item.poster,(loaded,total)=>{
                const liveBytes = completedUploadBytes + Math.min(loaded,total);
                setUploadProgress(Math.min(96,Math.round(8+(liveBytes/totalUploadBytes)*84)));
              });
              completedUploadBytes += item.poster.size;
              uploaded.push(posterPath);
            }
          }
          setUploadProgress(Math.min(98,Math.round(92+((i+1)/items.length)*6)));
          const createdDate=new Date();
          const createdAt=createdDate.toISOString();
          const expiresAt=new Date(createdDate.getTime()+24*60*60*1000).toISOString();
          const {error:insertError}=await supabase.from('statuses').insert({
            id,user_id:user.id,media_url:mediaPath,thumbnail_url:posterPath,media_type:item.kind,
            caption:item.caption||'',text_content:item.text_content||null,background_color:item.background_color||null,
            font_style:item.font_style||'sans',overlays:item.overlays||[],audience_type:draft.audience,
            audience_user_ids:draft.audienceIds||[],duration_seconds:item.duration||5,audio_url:audioPath,
            created_at:createdAt,expires_at:expiresAt
          });
          if(insertError) throw insertError;
          insertedIds.push(id);
        }catch(e){throw e;}
      }
      setUploadProgress(100);setNotice('Your Memo has been posted.');
      setFile(null);setAudioFile(null);setPreview('');setCaption('');setText('');setOverlays([]);setDrawPaths([]);setFilmstrip([]);
      setScreen('list');setStep('capture');setRetryData(null);
      await load();
    }catch(e){
      if(insertedIds.length) await supabase.from('statuses').delete().in('id',insertedIds).eq('user_id',user.id).catch(()=>{});
      if(uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded).catch(()=>{});
      setRetryData(draft);setDraftError(e?.message||'Upload failed. Your edits are saved; tap Retry to try again.');
    }finally{setUploading(false);setUploadProgress(0);}
  };

  const openViewer = async (group, own=false) => {
    setSelectedContact(group);setMyStatus(own);setViewerIndex(0);setPartIndex(0);setProgress(0);setViewerListOpen(false);setScreen('viewer');
    if(own) {
      const first=group.items[0];
      const {data}=await supabase.from('status_views').select('viewer_id,viewed_at').eq('status_id',first.id).order('viewed_at',{ascending:false});
      const ids=[...new Set((data||[]).map(x=>x.viewer_id))];
      const {data:people}=ids.length?await supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').in('id',ids):{data:[]};
      const map=new Map((people||[]).map(p=>[p.id,p]));
      setViewers((data||[]).map(v=>({...v,profile:map.get(v.viewer_id)})));
    }
  };

  const currentGroup=selectedContact;
  const currentStatus=currentGroup?.items?.[partIndex]||currentGroup?.items?.[0];
  useEffect(()=>{
    if(screen!=='viewer'||!currentStatus)return;
    if(!myStatus){
      supabase.from('status_views').upsert({status_id:currentStatus.id,viewer_id:user.id,viewed_at:new Date().toISOString()},{onConflict:'status_id,viewer_id',ignoreDuplicates:true})
        .then(({error:e})=>{if(!e)setViewed(old=>new Set([...old,currentStatus.id]));});
    }else{
      (async()=>{
        const {data}=await supabase.from('status_views').select('viewer_id,viewed_at').eq('status_id',currentStatus.id).order('viewed_at',{ascending:false});
        const ids=[...new Set((data||[]).map(x=>x.viewer_id))];
        const {data:people}=ids.length?await supabase.from('profiles').select('id,username,display_name,full_name,avatar_url').in('id',ids):{data:[]};
        const map=new Map((people||[]).map(p=>[p.id,p]));
        setViewers((data||[]).map(v=>({...v,profile:map.get(v.viewer_id)})));
      })();
    }
  },[screen,currentStatus?.id,myStatus,user.id]);
  useEffect(()=>{const v=viewerVideoRef.current;if(!v)return;if(paused)v.pause();else v.play().catch(()=>{});},[paused,currentStatus?.id]);
  const advance=useCallback((direction=1)=>{
    if(!currentGroup?.items?.length)return;
    const next=partIndex+direction;
    if(next>=0&&next<currentGroup.items.length){setPartIndex(next);setProgress(0);return;}
    if(myStatus){setScreen('list');return;}
    const index=grouped.findIndex(g=>g.user_id===currentGroup.user_id);
    const nextGroup=grouped[index+direction];
    if(nextGroup&&nextGroup.user_id!==user.id){openViewer(nextGroup,false);}
    else setScreen('list');
  },[currentGroup,partIndex,myStatus,grouped,user.id]);
  useEffect(()=>{if(screen==='viewer'&&progress>=100)advance(1);},[screen,progress,advance]);
  useEffect(()=>{
    if(screen!=='viewer'||!currentStatus||paused||viewerListOpen)return;
    if(currentStatus.media_type==='video') return undefined;
    let last=Date.now();
    timerRef.current=window.setInterval(()=>{
      const now=Date.now(); const elapsed=now-last; last=now;
      setProgress(p=>Math.min(100,p+(elapsed/5000)*100));
    },80);
    return()=>clearInterval(timerRef.current);
  },[screen,currentStatus?.id,currentStatus?.media_type,paused,viewerListOpen]);

  const sendReply = async (override) => {
    const messageText=(override??reply).trim();
    if(!messageText||!currentStatus||myStatus)return;
    try{
      const {error:e}=await supabase.from('unitary_messages').insert({
        sender_id:user.id,recipient_id:currentStatus.user_id,
        body:messageText,status_reply:{status_id:currentStatus.id,caption:currentStatus.caption||currentStatus.text_content||'',thumbnail_path:currentStatus.thumbnail_url||currentStatus.media_url||null}
      });
      if(e)throw e;
      setReply('');setNotice('Reply sent in Messages.');
    }catch(e){setError(e?.message||'Could not send your reply.');}
  };

  const deleteStatus = async status => {
    if(!window.confirm('Delete this Memo?'))return;
    const paths=[status.media_url,status.thumbnail_url,status.audio_url].filter(Boolean);
    if(paths.length){const {error:storageError}=await supabase.storage.from(BUCKET).remove(paths);if(storageError){setError(storageError.message);return;}}
    const {error:e}=await supabase.from('statuses').delete().eq('id',status.id).eq('user_id',user.id);
    if(e){setError(e.message);return;}
    const remaining=(currentGroup?.items||[]).filter(item=>item.id!==status.id);
    setSelectedContact(remaining.length?{...currentGroup,items:remaining}:null);
    if(!remaining.length){setScreen('list');setPartIndex(0);}else setPartIndex(Math.min(partIndex,remaining.length-1));
    setNotice('Memo deleted.');setViewerListOpen(false);await load();
  };

  const saveAudience = value => {setAudience(value);try{localStorage.setItem('unitary-memos-audience',JSON.stringify({type:value,ids:audienceIds}));}catch{}};
  useEffect(()=>{try{const raw=localStorage.getItem('unitary-memos-audience');if(raw){const v=JSON.parse(raw);if(['contacts','except','only'].includes(v.type))setAudience(v.type);if(Array.isArray(v.ids))setAudienceIds(v.ids);}}catch{}},[]);
  useEffect(()=>{try{localStorage.setItem('unitary-memos-audience',JSON.stringify({type:audience,ids:audienceIds}));}catch{}},[audience,audienceIds]);

  if(!active) return <div className="hidden"><span>{uploading?'Uploading Memos':''}</span></div>;

  return <div className="min-h-[70vh] text-white">
    {screen==='list'&&<>
      <div className="mb-5 flex items-center justify-between">
        <div><h1 className="text-2xl font-bold">Memos</h1><p className="mt-1 text-sm text-purple-100/60">Photos, videos and daily updates · 24 hours</p></div>
        <button onClick={()=>{setScreen('compose');setStep('capture');openCamera();}} className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-600"><Camera size={21}/></button>
      </div>
      {error&&<p className="mb-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {notice&&<p className="mb-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#10091f]/75">
        <div className="flex items-center gap-3 p-4">
          <button onClick={()=>mine.length?openViewer({user_id:user.id,profile:mine[0]?.profile || {display_name:'My status'},items:mine},true):(setScreen('compose'),setStep('capture'),openCamera())} className="relative shrink-0">
            <div className="rounded-full border-2 border-dashed border-purple-300 p-1"><Avatar profile={mine[0]?.profile || {display_name:'You',avatar_url:user.user_metadata?.avatar_url}} size="h-14 w-14"/></div>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#10091f] bg-emerald-500"><Plus size={15}/></span>
          </button>
          <button onClick={()=>mine.length?openViewer({user_id:user.id,profile:{display_name:'My status'},items:mine},true):(setScreen('compose'),setStep('capture'),openCamera())} className="min-w-0 flex-1 text-left">
            <p className="font-semibold">My status</p><p className="text-xs text-purple-100/55">{mine.length?mine.length+' updates · '+ago(mine[mine.length-1].created_at):'Tap to add a status update'}</p>
          </button>
          {uploading&&<div className="relative h-9 w-9 rounded-full border-4 border-white/15 border-t-emerald-400"><span className="absolute inset-0 flex items-center justify-center text-[9px]">{uploadProgress}%</span></div>}
          <button onClick={()=>{setScreen('compose');setStep('capture');openCamera();}} aria-label="Add a Memo" className="rounded-full p-2 text-purple-100/70"><Plus/></button>
        </div>
        <div className="border-t border-white/10"/>
        {loading?<div className="flex justify-center p-8"><LoaderCircle className="animate-spin"/></div>:
          grouped.filter(g=>g.user_id!==user.id).length===0?<p className="p-7 text-center text-sm text-purple-100/55">No Memos from people you follow yet.</p>:
          grouped.filter(g=>g.user_id!==user.id).map(group=>{
            const unseen=group.items.some(x=>!viewed.has(x.id));
            const last=group.items[group.items.length-1];
            return <button key={group.user_id} onClick={()=>openViewer(group)} className="flex w-full items-center gap-3 border-b border-white/5 p-4 text-left last:border-0 hover:bg-white/5">
              <div className={'rounded-full p-[3px] '+(unseen?'bg-gradient-to-tr from-emerald-400 via-cyan-400 to-violet-500':'bg-white/20')}><div className="rounded-full bg-[#10091f] p-[2px]"><Avatar profile={group.profile}/></div></div>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{displayName(group.profile)}</p><p className="text-xs text-purple-100/55">{ago(last.created_at)}</p></div>
              <span className="text-xs text-purple-100/45">{group.items.length} update{group.items.length===1?'':'s'}</span>
            </button>;
          })}
      </div>
      {retryData&&<div className="mt-4 rounded-2xl border border-rose-300/20 bg-rose-400/10 p-4"><p className="text-sm text-rose-100">{draftError||'Your Memo is ready to retry.'}</p><button onClick={()=>publish(retryData)} className="mt-3 rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold">Retry upload</button></div>}
      {uploading&&<p className="mt-3 text-xs text-purple-100/50">Upload continues while you browse other Unitary tabs.</p>}
    </>}

    {screen==='compose'&&<>
      <div className="mb-3 flex items-center justify-between"><button onClick={()=>{stopCamera();setScreen('list');}} className="rounded-full p-2"><ChevronLeft/></button><p className="font-semibold">{step==='capture'?'Create a Memo':step==='edit'?'Edit Memo':'Choose audience'}</p><button onClick={()=>{stopCamera();setScreen('list');}} className="rounded-full p-2"><X/></button></div>
      {notice&&<p role="status" className="mb-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">{notice}</p>}
      {step==='capture'&&<div className="relative mx-auto flex aspect-[9/16] max-h-[68vh] w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-white/10 bg-black">
        {cameraOn?<video ref={cameraRef} autoPlay muted playsInline className="h-full w-full object-cover"/>:
          <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#17102c] to-black"><Camera size={44} className="text-purple-200"/><p className="text-sm text-purple-100/65">Camera preview</p><button onClick={openCamera} className="rounded-full bg-purple-600 px-5 py-3 text-sm font-semibold">Open camera</button></div>}
        <div className="absolute left-4 right-4 top-[max(env(safe-area-inset-top),1rem)] flex justify-between"><button onClick={()=>setCameraFacing(x=>x==='environment'?'user':'environment')} className="rounded-full bg-black/45 p-3"><RotateCw/></button><button onClick={async()=>{try{const track=streamRef.current?.getVideoTracks()[0];await track?.applyConstraints({advanced:[{torch:!flash}]});setFlash(!flash);}catch{setError('Flash is not supported by this camera.');}}} className="rounded-full bg-black/45 p-3"><Flashlight/></button></div>
        <div className="absolute bottom-[max(env(safe-area-inset-bottom),1.25rem)] left-0 right-0 flex items-center justify-around">
          <label className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20"><ImageIcon/><input type="file" accept="image/*,video/*,audio/*" multiple className="hidden" onChange={chooseGallery}/></label>
          <button onPointerDown={()=>{recordingGestureRef.current=false;holdTimerRef.current=window.setTimeout(()=>{recordingGestureRef.current=true;startRecording();},250);}} onPointerUp={()=>{clearTimeout(holdTimerRef.current);if(recorderRef.current?.state==='recording')stopRecording();else if(!recordingGestureRef.current)capturePhoto();}} onPointerCancel={()=>{clearTimeout(holdTimerRef.current);if(recorderRef.current?.state==='recording')stopRecording();}} onPointerLeave={()=>{clearTimeout(holdTimerRef.current);if(recorderRef.current?.state==='recording')stopRecording();}} className={'h-[74px] w-[74px] rounded-full border-[6px] border-white '+(recording?'bg-rose-500':'bg-white/20')}>{recording?<span className="text-xs font-bold">REC</span>:null}</button>
          <button onClick={()=>{setText('');setMediaKind('text');setStep('edit');setScreen('compose');stopCamera();}} className="rounded-xl bg-white/20 px-3 py-3 text-sm font-semibold">Text</button>
        </div>
        {recording&&<p className="absolute bottom-28 left-0 right-0 text-center text-xs font-semibold">Recording · up to 60 seconds</p>}
        {galleryOpen&&<div className="absolute inset-0 z-40 overflow-y-auto bg-[#0b0715] p-3"><div className="mb-3 flex items-center justify-between"><div><p className="font-semibold">Choose media</p><p className="text-xs text-purple-100/60">Select photos, videos and audio together.</p></div><button onClick={()=>setGalleryOpen(false)} className="rounded-full bg-white/10 p-2"><X/></button></div><div className="grid grid-cols-3 gap-2">{galleryPreviews.map(item=>{const selected=selectedGalleryKeys.includes(item.key);return <button key={item.key} onClick={()=>setSelectedGalleryKeys(old=>selected?old.filter(k=>k!==item.key):[...old,item.key])} className={'relative aspect-square overflow-hidden rounded-xl border-2 '+(selected?'border-purple-400':'border-transparent')+' bg-white/10'}>{item.file.type.startsWith('video/')?<video src={item.url} muted playsInline preload="metadata" className="h-full w-full object-cover"/>:item.file.type.startsWith('image/')?<img src={item.url} alt="Gallery item" className="h-full w-full object-cover"/>:<div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center"><span className="text-3xl">♫</span><span className="w-full truncate text-[10px]">{item.file.name}</span></div>}{selected&&<span className="absolute right-1 top-1 rounded-full bg-purple-600 px-2 py-0.5 text-xs">{selectedGalleryKeys.indexOf(item.key)+1}</span>}</button>})}</div><button disabled={!selectedGalleryKeys.some(k=>{const f=galleryPreviews.find(x=>x.key===k)?.file;return f?.type.startsWith('image/')||f?.type.startsWith('video/');})} onClick={()=>{const chosen=galleryPreviews.filter(x=>selectedGalleryKeys.includes(x.key)).map(x=>x.file);const first=chosen.find(f=>f.type.startsWith('image/')||f.type.startsWith('video/'));if(first)chooseFile(first,chosen);}} className="sticky bottom-0 mt-4 w-full rounded-xl bg-purple-600 py-3 font-semibold disabled:opacity-40">Use {selectedGalleryKeys.length} selected items</button></div>}
      </div>}
      {step==='edit'&&<div className="mx-auto max-w-sm">
        <div className="relative aspect-[9/16] max-h-[58vh] overflow-hidden rounded-3xl border border-white/10 bg-black" onPointerMove={e=>{if(drawingRef.current){const r=e.currentTarget.getBoundingClientRect();const point={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,color:penColor};drawPathsRef.current.push(point);}}} onPointerUp={()=>{drawingRef.current=false;setDrawPaths([...drawPathsRef.current]);}}>
          {mediaKind==='text'?<div className="flex h-full items-center justify-center p-8 text-center" style={{background}}><textarea value={text} onChange={e=>setText(e.target.value)} placeholder="Type your Memo..." aria-label="Memo text" data-testid="memo-text-editor" className="w-full resize-none bg-transparent text-center text-3xl font-bold text-white outline-none placeholder:text-white/50" style={{fontFamily:font}}/></div>:
            mediaKind==='video'?<video ref={videoRef} src={preview} controls playsInline className={'h-full w-full '+(cropMode?'object-cover':'object-contain')} style={cropMode?{objectPosition:`${cropX}% ${cropY}%`,transform:`scale(${cropZoom})`}:undefined}/>:<img src={preview} alt="Memo preview" className={'h-full w-full '+(cropMode?'object-cover':'object-contain')} style={cropMode?{objectPosition:`${cropX}% ${cropY}%`,transform:`scale(${cropZoom})`}:undefined}/>}
          {overlays.map(o=><div key={o.id} onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))moveOverlay(o.id,e);}} className="absolute -translate-x-1/2 -translate-y-1/2 touch-none rounded-lg bg-black/20 px-2 py-1 font-semibold" style={{left:o.x+'%',top:o.y+'%',fontSize:o.size,color:o.color}}>{o.text}</div>)}
          <svg className="pointer-events-none absolute inset-0 h-full w-full">{drawPaths.map((p,i)=>i>0?<line key={i} x1={drawPaths[i-1].x*100+'%'} y1={drawPaths[i-1].y*100+'%'} x2={p.x*100+'%'} y2={p.y*100+'%'} stroke={p.color} strokeWidth="4" strokeLinecap="round"/>:null)}</svg>
        </div>
        <div className="my-3 flex flex-wrap items-center justify-center gap-2">
          <button onClick={()=>setCropMode(x=>!x)} aria-label="Crop and position" className="rounded-xl bg-white/10 p-2" title="Crop"><Crop size={18}/></button>
          {mediaKind==='text'&&<select value={font} onChange={e=>setFont(e.target.value)} className="rounded-lg bg-[#211735] p-2 text-xs"><option value="sans">Sans</option><option value="serif">Serif</option><option value="cursive">Cursive</option></select>}
          <button onClick={()=>addOverlay('emoji')} className="rounded-xl bg-white/10 p-2" title="Sticker"><Smile size={18}/></button>
          <button onClick={()=>addOverlay('text')} className="rounded-xl bg-white/10 p-2" title="Text"><Type size={18}/></button>
          <button onClick={()=>{drawingRef.current=true;}} className="rounded-xl bg-white/10 p-2" title="Draw"><PenLine size={18}/></button>
          <input aria-label="Pen color" type="color" value={penColor} onChange={e=>setPenColor(e.target.value)} className="h-9 w-9 rounded-lg bg-transparent"/>
          <button onClick={undoEdit} className="rounded-xl bg-white/10 p-2" title="Undo"><Undo2 size={18}/></button>
          {mediaKind==='text'&&<div className="flex gap-1">{COLORS.slice(0,5).map(c=><button key={c} onClick={()=>setBackground(c)} className="h-7 w-7 rounded-full border border-white/40" style={{background:c}}/>)}</div>}
        </div>
        {cropMode&&mediaKind!=='text'&&<div className="mb-3 space-y-3 rounded-xl bg-white/5 p-3" data-testid="memo-crop-editor">
          <p className="text-xs font-semibold text-purple-100/80">Crop and position</p>
          <label className="block text-xs">Zoom · {cropZoom.toFixed(1)}×<input aria-label="Crop zoom" type="range" min="1" max="2.5" step="0.1" value={cropZoom} onChange={e=>setCropZoom(Number(e.target.value))} className="w-full"/></label>
          <label className="block text-xs">Horizontal · {cropX}%<input aria-label="Crop horizontal position" type="range" min="0" max="100" value={cropX} onChange={e=>setCropX(Number(e.target.value))} className="w-full"/></label>
          <label className="block text-xs">Vertical · {cropY}%<input aria-label="Crop vertical position" type="range" min="0" max="100" value={cropY} onChange={e=>setCropY(Number(e.target.value))} className="w-full"/></label>
        </div>}
        {overlays.length>0&&<div className="mb-2 space-y-2">{overlays.map(o=><div key={o.id} className="flex items-center gap-2 rounded-xl bg-white/5 p-2"><input value={o.text} onChange={e=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,text:e.target.value}:x))} className="min-w-0 flex-1 bg-transparent text-xs outline-none"/><button onClick={()=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,size:Math.max(12,x.size-3)}:x))} className="rounded bg-white/10 px-2 py-1 text-xs">−</button><button onClick={()=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,size:Math.min(64,x.size+3)}:x))} className="rounded bg-white/10 px-2 py-1 text-xs">+</button><input type="color" value={o.color} onChange={e=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,color:e.target.value}:x))} className="h-7 w-7 bg-transparent"/><button onClick={()=>setOverlays(old=>old.filter(x=>x.id!==o.id))} className="text-xs text-rose-200">Delete</button></div>)}</div>}
        {mediaKind==='video'&&<div className="mb-3 rounded-xl bg-white/5 p-3" data-testid="memo-video-trimmer"><p className="mb-2 text-xs text-purple-100/60">Trim · maximum 60 seconds</p>
          {filmstrip.length>0&&<div className="mb-3 grid grid-cols-7 gap-1" aria-label="Video filmstrip">{filmstrip.map((frame,index)=><img key={index} src={frame} alt={`Video frame ${index+1}`} className="h-12 min-w-0 w-full rounded object-cover"/>)}</div>}<label className="block text-xs">Start: {trimStart.toFixed(1)}s<input aria-label="Trim start" type="range" min="0" max={Math.max(0,Math.min(59,videoDuration-1))} step=".5" value={Math.min(trimStart,Math.max(0,videoDuration-1))} onChange={e=>{setTrimStart(Number(e.target.value));setTrimEnd(x=>Math.min(videoDuration,Math.max(x,Number(e.target.value)+1)));}} className="w-full"/></label><label className="mt-2 block text-xs">End: {trimEnd.toFixed(1)}s<input aria-label="Trim end" type="range" min={Math.min(videoDuration,Math.max(1,trimStart+1))} max={Math.min(60,videoDuration)} step=".5" value={Math.min(trimEnd,Math.min(60,videoDuration))} onChange={e=>setTrimEnd(Math.min(videoDuration,Math.max(trimStart+1,Number(e.target.value))))} className="w-full"/></label></div>}
        {mediaKind==='photo'&&<div className="my-3 rounded-xl bg-white/5 p-3"><label className="flex flex-wrap items-center gap-2 text-sm font-medium"><span>Attach audio to this picture</span><input aria-label="Attach audio to picture" type="file" accept="audio/*" className="min-w-0 flex-1 text-xs" onChange={e=>setAudioFile(e.target.files?.[0]||null)}/></label>{audioFile&&<div className="mt-2 flex items-center justify-between gap-2"><span className="truncate text-xs text-purple-100/70">{audioFile.name}</span><button type="button" onClick={()=>setAudioFile(null)} className="text-xs text-rose-200">Remove</button></div>}</div>}
        <input value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Add a caption..." className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none"/>
        <button onClick={()=>setStep('audience')} disabled={mediaKind==='text'&&!text.trim()} className="mt-3 w-full rounded-xl bg-purple-600 py-3 font-semibold disabled:opacity-50">Next</button>
      </div>}
      {step==='audience'&&<div className="mx-auto max-w-sm rounded-3xl border border-white/10 bg-[#10091f]/80 p-5">
        <h2 className="text-lg font-semibold">Share your Memo</h2><p className="mt-1 text-sm text-purple-100/60">Choose who can see this update.</p>
        <button onClick={()=>setAudienceOpen(x=>!x)} className="mt-4 flex w-full items-center justify-between rounded-xl bg-white/5 p-4 text-left"><span>{audience==='contacts'?'My contacts':audience==='except'?'My contacts except…':'Only share with…'}</span><Users size={18}/></button>
        {audienceOpen&&<div className="mt-2 space-y-2">{[['contacts','My contacts'],['except','My contacts except…'],['only','Only share with…']].map(([v,label])=><button key={v} onClick={()=>{saveAudience(v);setAudienceOpen(false);}} className="flex w-full justify-between rounded-lg p-3 text-sm hover:bg-white/10">{label}{audience===v&&<Check size={16}/>}</button>)}</div>}
        {audience!=='contacts'&&<div className="mt-3 max-h-56 space-y-2 overflow-y-auto">{contacts.map(p=><label key={p.id} className="flex items-center gap-3 rounded-xl p-2"><Avatar profile={p} size="h-9 w-9"/><span className="min-w-0 flex-1 truncate text-sm">{displayName(p)}</span><input type="checkbox" checked={audienceIds.includes(p.id)} onChange={e=>setAudienceIds(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/></label>)}{contacts.length===0&&<p className="text-xs text-purple-100/50">No people you follow are available to select yet.</p>}</div>}
        <div className="mt-6 flex items-center justify-between"><button onClick={()=>setStep('edit')} className="rounded-xl bg-white/10 px-4 py-3">Back</button><button onClick={()=>publish({file,mediaKind,text,caption,background,font,overlays,drawPaths,audience,audienceIds,cropMode,cropZoom,cropX,cropY,audioFile,batchFiles})} disabled={uploading} aria-label="Publish Memo" data-testid="publish-memo" className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white disabled:opacity-50">{uploading?<LoaderCircle className="animate-spin"/>:<Send size={23}/>}</button></div>
        {uploading&&<div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400 transition-all" style={{width:uploadProgress+'%'}}/></div>}
        {draftError&&<p className="mt-3 text-sm text-rose-200">{draftError}</p>}
      </div>}
    </>}

    {screen==='viewer'&&currentStatus&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="relative h-[100dvh] w-full max-w-lg overflow-hidden bg-black pt-[max(env(safe-area-inset-top),8px)] pb-[max(env(safe-area-inset-bottom),8px)]" onPointerDown={e=>{pointerStartRef.current={x:e.clientX,y:e.clientY,time:Date.now()};setPaused(true);}} onPointerUp={e=>{const p=pointerStartRef.current;setPaused(false);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(dy>90){setScreen('list');return;}if(Math.abs(dx)>90){advance(dx<0?1:-1);return;}if(e.clientX>window.innerWidth*.65)advance(1);else if(e.clientX<window.innerWidth*.35)advance(-1);}}>
        <div className="absolute left-3 right-3 top-3 z-20 flex gap-1">{currentGroup.items.map((it,i)=><div key={it.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"><div className="h-full bg-white" style={{width:i<partIndex?'100%':i===partIndex?progress+'%':'0%'}}/></div>)}</div>
        <div className="absolute left-4 right-4 top-7 z-20 flex items-center justify-between"><div className="flex min-w-0 items-center gap-2"><Avatar profile={currentGroup.profile} size="h-9 w-9"/><div className="min-w-0"><p className="truncate text-sm font-semibold">{myStatus?'My status':displayName(currentGroup.profile)}</p><p className="text-[11px] text-white/65">{ago(currentStatus.created_at)}</p></div></div><div className="flex gap-3"><button onClick={e=>{e.stopPropagation();setViewerListOpen(x=>!x);}} className="rounded-full bg-black/35 p-2"><Eye size={18}/></button><button onClick={e=>{e.stopPropagation();setScreen('list');}} className="rounded-full bg-black/35 p-2"><X/></button></div></div>
        {currentStatus.media_type==='text'?<div className="flex h-full items-center justify-center p-8 text-center" style={{background:currentStatus.background_color||'#6d28d9'}}><p className="whitespace-pre-wrap text-3xl font-bold" style={{fontFamily:currentStatus.font_style||'sans'}}>{currentStatus.text_content}</p></div>:
          currentStatus.media_type==='video'?<video ref={viewerVideoRef} src={currentStatus.mediaSigned} poster={currentStatus.posterSigned||undefined} autoPlay playsInline className="h-full w-full object-contain" onEnded={()=>advance(1)} onTimeUpdate={e=>setProgress(Math.min(100,e.currentTarget.currentTime/Math.max(1,currentStatus.duration_seconds)*100))}/>:
          <img src={currentStatus.mediaSigned} alt="" className="h-full w-full object-contain"/>}
        {Array.isArray(currentStatus.overlays)&&currentStatus.overlays.filter(o=>o.kind!=='drawing').map(o=><div key={o.id} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-semibold" style={{left:o.x+'%',top:o.y+'%',fontSize:o.size,color:o.color}}>{o.text}</div>)}
        {Array.isArray(currentStatus.overlays)&&currentStatus.overlays.filter(o=>o.kind==='drawing').map(o=><svg key={o.id} className="pointer-events-none absolute inset-0 h-full w-full">{(o.points||[]).map((p,i)=>i>0?<line key={i} x1={(o.points[i-1].x*100)+'%'} y1={(o.points[i-1].y*100)+'%'} x2={(p.x*100)+'%'} y2={(p.y*100)+'%'} stroke={p.color||'#fff'} strokeWidth="4" strokeLinecap="round"/>:null)}</svg>)}
        {currentStatus.audioSigned&&<audio src={currentStatus.audioSigned} controls preload="none" className="absolute bottom-24 left-4 right-4 z-30 mx-auto w-[calc(100%-2rem)]"/>}
        {currentStatus.audioSigned&&<audio src={currentStatus.audioSigned} controls preload="none" className="absolute bottom-24 left-4 right-4 z-30 mx-auto w-[calc(100%-2rem)]"/>}
        {currentStatus.caption&&<p className="absolute bottom-24 left-5 right-5 z-20 text-center text-sm text-white drop-shadow">{currentStatus.caption}</p>}
        {!myStatus&&<div className="absolute bottom-5 left-4 right-4 z-30 flex items-center gap-2" onPointerDown={e=>e.stopPropagation()}><input value={reply} onChange={e=>setReply(e.target.value)} placeholder={'Reply to '+displayName(currentGroup.profile)+'…'} className="min-w-0 flex-1 rounded-full border border-white/40 bg-black/35 px-4 py-3 text-sm text-white outline-none placeholder:text-white/70"/><button onClick={sendReply} className="rounded-full bg-white/15 p-3"><Send size={18}/></button><button onClick={()=>sendReply('❤️')} className="rounded-full bg-white/15 p-3"><Heart size={19}/></button></div>}
        {myStatus&&<div className="absolute bottom-5 left-4 right-4 z-30 flex items-center justify-between rounded-full bg-black/45 px-4 py-3"><button onClick={()=>setViewerListOpen(x=>!x)} className="flex items-center gap-2 text-sm"><Eye size={18}/>{viewers.length} views</button><button onClick={()=>deleteStatus(currentStatus)} className="flex items-center gap-2 text-sm text-rose-200"><Trash2 size={17}/>Delete</button><button onClick={()=>{setScreen('compose');setStep('capture');openCamera();}} className="flex items-center gap-2 text-sm"><Plus size={17}/>Add</button></div>}
        {viewerListOpen&&<div className="absolute inset-x-0 bottom-0 z-40 max-h-[65%] overflow-y-auto rounded-t-3xl bg-[#10091f] p-4" onPointerDown={e=>e.stopPropagation()}><div className="mb-3 flex justify-between"><p className="font-semibold">Viewed by</p><button onClick={()=>setViewerListOpen(false)}><X/></button></div>{viewers.map(v=><div key={v.viewer_id} className="flex items-center gap-3 border-b border-white/5 py-3"><Avatar profile={v.profile} size="h-9 w-9"/><div className="min-w-0 flex-1"><p className="text-sm">{displayName(v.profile)}</p><p className="text-xs text-white/50">{ago(v.viewed_at)}</p></div></div>)}</div>}
      </div>
    </div>}
    {screen==='compose'&&uploading&&<div className="fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-white/15 bg-[#10091f]/95 p-3 shadow-xl"><LoaderCircle className="animate-spin"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">Posting your Memo… {uploadProgress}%</p><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400" style={{width:uploadProgress+'%'}}/></div></div><button onClick={()=>setScreen('list')} className="rounded-lg bg-white/10 px-3 py-2 text-xs">Continue</button></div>}
    <input id="memo-gallery" type="file" accept="image/*,video/*" multiple className="hidden" onChange={chooseGallery}/>
  </div>;
}
