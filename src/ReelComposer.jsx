import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,X,Camera,Music2,Sticker,Type,Download,Volume2,VolumeX,Scissors,Search,MapPin,Users,LoaderCircle,Check} from 'lucide-react';
import {supabase} from './supabaseClient.js';
const MAX=100*1024*1024, LIMIT=180, TRACKS=['Original audio','Ambient piano','City lights','Soft focus','Summer drive','Cosmic drift','Acoustic morning'];
const fmt=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
const durationOf=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),v=document.createElement('video');v.preload='metadata';v.onloadedmetadata=()=>{URL.revokeObjectURL(u);ok(v.duration)};v.onerror=()=>{URL.revokeObjectURL(u);no(Error('This video could not be opened.'))};v.src=u});
const frameOf=v=>new Promise((ok,no)=>{const s=Math.min(1,720/(v.videoWidth||720)),c=document.createElement('canvas');c.width=Math.round((v.videoWidth||720)*s);c.height=Math.round((v.videoHeight||1280)*s);const x=c.getContext('2d');if(!x)return no(Error('Could not capture cover'));x.drawImage(v,0,0,c.width,c.height);c.toBlob(b=>b?ok(b):no(Error('Could not encode cover')),'image/jpeg',.86)});

let ffmpegLoadPromise = null;
let ffmpegProgressHandler = null;
let ffmpegLogHandler = null;
let ffmpegDownloadHandler = null;
async function cachedFFmpegBlobURL(url,mime){
 const cacheName='unitary-ffmpeg-core-v1';let response=null;
 try{if('caches' in window){const cache=await caches.open(cacheName);response=await cache.match(url);}}catch(e){console.warn('[Clips:FFmpeg cache] Cache read failed',e);}
 if(!response){
  const res=await fetch(url,{cache:'no-cache'});if(!res.ok)throw new Error('Could not download converter asset ('+res.status+').');
  const total=Number(res.headers.get('content-length'))||0,reader=res.body?.getReader(),chunks=[];let loaded=0;
  if(reader){while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);loaded+=value.byteLength;ffmpegDownloadHandler?.({url,loaded,total});}}
  else{const blob=await res.blob();chunks.push(new Uint8Array(await blob.arrayBuffer()));loaded=blob.size;ffmpegDownloadHandler?.({url,loaded,total});}
  const blob=new Blob(chunks,{type:mime});response=new Response(blob,{headers:{'Content-Type':mime,'Content-Length':String(blob.size)}});
  try{if('caches' in window){const cache=await caches.open(cacheName);await cache.put(url,response.clone());}}catch(e){console.warn('[Clips:FFmpeg cache] Cache write failed',e);}
 }
 return URL.createObjectURL(await response.blob());
}
async function getSharedFFmpeg(){
 if(!ffmpegLoadPromise){
  ffmpegLoadPromise=(async()=>{
   const [{FFmpeg},{fetchFile}]=await Promise.all([import('@ffmpeg/ffmpeg'),import('@ffmpeg/util')]);
   const ffmpeg=new FFmpeg();
   ffmpeg.on('log',({message})=>{console.info('[Clips:FFmpeg log]',message);ffmpegLogHandler?.(message);});
   ffmpeg.on('progress',event=>ffmpegProgressHandler?.(event));
   const baseURL=new URL(`${import.meta.env.BASE_URL}ffmpeg/`,window.location.origin).href.replace(/\/$/,'');
   const coreAssetURL=`${baseURL}/ffmpeg-core.js`;
   const wasmAssetURL=`${baseURL}/ffmpeg-core.wasm`;
   console.info('[Clips:Stage A] Loading pinned single-thread FFmpeg core',{coreURL:coreAssetURL,wasmURL:wasmAssetURL});
   await Promise.race([
    (async()=>{
     const coreURL=await cachedFFmpegBlobURL(coreAssetURL,'text/javascript');
     const wasmURL=await cachedFFmpegBlobURL(wasmAssetURL,'application/wasm');
     await ffmpeg.load({coreURL,wasmURL});
    })(),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Self-hosted FFmpeg core loading exceeded 180 seconds.')),180000))
   ]);
   console.info('[Clips:Stage A] FFmpeg core loaded successfully',{coreURL:coreAssetURL,wasmURL:wasmAssetURL});
   return {ffmpeg,fetchFile};
  })().catch(error=>{ffmpegLoadPromise=null;throw error;});
 }
 return ffmpegLoadPromise;
}

async function inspectClipFile(file){
 const {Input,ALL_FORMATS,BlobSource,canEncodeVideo,canEncodeAudio}=await import('mediabunny');
 const inputMedia=new Input({formats:ALL_FORMATS,source:new BlobSource(file)});
 const videoTrack=await inputMedia.getPrimaryVideoTrack();if(!videoTrack)throw new Error('No video track was found.');
 const audioTrack=await inputMedia.getPrimaryAudioTrack();
 const [videoCodec,audioCodec,duration,videoDecodable,videoEncodable,audioEncodable]=await Promise.all([videoTrack.getCodec(),audioTrack?audioTrack.getCodec():Promise.resolve(null),inputMedia.computeDuration(),videoTrack.canDecode(),canEncodeVideo('avc'),audioTrack?canEncodeAudio('aac'):Promise.resolve(true)]);
 const probe=document.createElement('video'),url=URL.createObjectURL(file);
 const browserCodecSupport=!!probe.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"');
 let browserPlayable=false;
 try{probe.muted=true;probe.playsInline=true;probe.preload='auto';probe.src=url;await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Video preview timed out.')),9000);probe.addEventListener('canplay',()=>{clearTimeout(timer);resolve();},{once:true});probe.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('Browser cannot decode this video.'));},{once:true});probe.load();});browserPlayable=true;}
 catch(e){console.info('[Clips:probe] HTML video decode check did not pass',e?.message||e);}
 finally{probe.pause();probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url);}
 const isMp4=file.type==='video/mp4'||/\.mp4$/i.test(file.name);
 const direct=videoCodec==='avc'&&(!audioTrack||audioCodec==='aac')&&browserCodecSupport&&browserPlayable&&isMp4;
 return {direct,duration:Number(duration)||0,videoCodec:videoCodec||'unknown',audioCodec:audioCodec||'none',browserPlayable,browserCodecSupport,webCodecsReady:videoDecodable&&videoEncodable&&audioEncodable};
}
async function createPosterFromBlob(blob,at=.5){
 const url=URL.createObjectURL(blob),v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=url;
 try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Video thumbnail preview timed out.')),15000);v.onloadedmetadata=()=>{clearTimeout(timer);resolve();};v.onerror=()=>{clearTimeout(timer);reject(new Error('Could not decode a frame for the thumbnail.'));};v.load();});v.currentTime=Math.min(at,Math.max(0,v.duration-.05));await new Promise((resolve,reject)=>{v.onseeked=resolve;v.onerror=()=>reject(new Error('Could not seek video for thumbnail.'));});return {poster:await frameOf(v),width:v.videoWidth,height:v.videoHeight,duration:v.duration};}
 finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
}

export default function ReelComposer({user,onClose,onPublished,initialFile=null}){
 const [step,S]=useState(initialFile?'edit':'select'),[file,F]=useState(initialFile),[gallery,G]=useState([]),[duration,D]=useState(0),[mediaTab,MT]=useState('REEL'),[cameraOpen,CA]=useState(false),[cameraError,CE]=useState(''),[caption,C]=useState(''),[start,A]=useState(0),[end,E]=useState(0),[muted,M]=useState(true),[playing,P]=useState(true),[music,U]=useState(''),[musicSearch,MS]=useState(''),[location,L]=useState(''),[tagged,T]=useState([]),[query,Q]=useState(''),[users,US]=useState([]),[overlays,O]=useState([]),[draft,DR]=useState(''),[color,CO]=useState('#ffffff'),[size,SI]=useState(28),[panel,PN]=useState(''),[cover,CV]=useState(null),[coverTime,CT]=useState(.5),[busy,B]=useState(false),[stage,ST]=useState(''),[progress,PR]=useState(0),[error,ER]=useState(''),[videoReadiness,VR]=useState(initialFile?'checking':''),[converterDownload,CD]=useState('');
 const clipInfoRef=useRef(null),input=useRef(null),video=useRef(null),coverVideo=useRef(null),cameraVideo=useRef(null),cameraStream=useRef(null),preview=useMemo(()=>file?URL.createObjectURL(file):'', [file]),coverURL=useRef('');
 const galleryItems=useMemo(()=>gallery.map(f=>({file:f,url:URL.createObjectURL(f)})),[gallery]);
 useEffect(()=>{if(!initialFile)return;let active=true;inspectClipFile(initialFile).then(info=>{if(!active)return;clipInfoRef.current=info;D(info.duration);A(0);E(info.duration);VR(info.direct?'direct':'convert');}).catch(e=>{console.warn('[Clips:initial probe]',e);if(active){D(0);A(0);E(0);VR('convert');clipInfoRef.current={direct:false,webCodecsReady:false};}});return()=>{active=false;}},[initialFile]);
 useEffect(()=>{if(videoReadiness!=='convert'||clipInfoRef.current?.webCodecsReady)return;let active=true;ffmpegDownloadHandler=({loaded,total})=>{if(active)CD((loaded/1048576).toFixed(1)+' MB'+(total?' / '+(total/1048576).toFixed(1)+' MB':''));};let idleId=null,timerId=null;const preload=()=>{if(!active)return;getSharedFFmpeg().then(()=>{if(active)CD('Converter cached');}).catch(error=>{console.info('[Clips:FFmpeg] Background fallback preload unavailable; it will retry only if needed.',error);if(active)CD('');});};if('requestIdleCallback' in window)idleId=window.requestIdleCallback(preload,{timeout:6000});else timerId=setTimeout(preload,2500);return()=>{active=false;ffmpegDownloadHandler=null;if(idleId!==null&&'cancelIdleCallback' in window)window.cancelIdleCallback(idleId);if(timerId!==null)clearTimeout(timerId);};},[videoReadiness]);
 useEffect(()=>()=>galleryItems.forEach(x=>URL.revokeObjectURL(x.url)),[galleryItems]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);if(coverURL.current)URL.revokeObjectURL(coverURL.current)},[preview]);
 useEffect(()=>{if(!cameraOpen)return;let live=true;const media=navigator.mediaDevices;if(!media?.getUserMedia){CE('Camera is not supported in this browser. Choose a video from your files instead.');return()=>{live=false;};}media.getUserMedia({video:{facingMode:'environment'},audio:false}).then(stream=>{if(!live){stream.getTracks().forEach(t=>t.stop());return;}cameraStream.current=stream;if(cameraVideo.current){cameraVideo.current.onloadedmetadata=()=>cameraVideo.current?.play().catch(()=>{});cameraVideo.current.srcObject=stream;}}).catch(e=>{CE(e?.name==='NotAllowedError'?'Camera permission was denied. You can choose a video from your files instead.':'Camera could not start. Choose a video from your files instead.');});return()=>{live=false;cameraStream.current?.getTracks().forEach(t=>t.stop());cameraStream.current=null;if(cameraVideo.current)cameraVideo.current.srcObject=null;}},[cameraOpen]);
 const clearSelection=()=>{F(null);D(0);A(0);E(0);G([]);ER('');VR('');clipInfoRef.current=null;CD('');if(input.current)input.current.value='';};
 const pick=async f=>{if(!f)return;ER('');VR('checking');if(!f.type.startsWith('video/')){ER('Choose a video file.');VR('');if(input.current)input.current.value='';return;}if(f.size>MAX){ER('Videos must be 100 MB or smaller.');VR('');if(input.current)input.current.value='';return;}try{const info=await inspectClipFile(f);if(info.duration>LIMIT){ER('Videos must be 3 minutes or shorter.');VR('');if(input.current)input.current.value='';return;}F(f);G([f]);D(info.duration);A(0);E(info.duration);clipInfoRef.current=info;VR(info.direct?'direct':'convert');CA(false);console.info('[Clips:probe]',info);}catch(e){console.warn('[Clips:probe] Metadata probe failed; conversion will be attempted.',e);F(f);G([f]);D(0);A(0);E(0);clipInfoRef.current={direct:false,duration:0,videoCodec:'unknown',audioCodec:'unknown',browserPlayable:false,webCodecsReady:false};VR('convert');CA(false);}finally{if(input.current)input.current.value='';}};
 const chooseFile=()=>{if(input.current){input.current.accept='video/*';input.current.click();}};
 const leaveCamera=()=>{CA(false);cameraStream.current?.getTracks().forEach(t=>t.stop());cameraStream.current=null;};
 const back=()=>{if(busy)return;if(step==='details')S('edit');else if(step==='edit')S('select');else onClose()};
 const searchUsers=async q=>{Q(q);const {data}=await supabase.from('profiles').select('id,username,display_name,avatar_url').ilike('username','%'+q.replace(/^[@#]/,'')+'%').limit(8);US(data||[])};
 const addOverlay=(value,kind)=>{O(v=>[...v,{id:crypto.randomUUID(),value,kind,x:50,y:48,color,size}]);PN('')};
 const processWithFFmpeg=async()=>{
  let ff,fetchFile,activeStage='A';
  const log=[];
  ffmpegLogHandler=message=>log.push(message);
  const inputName='input.'+((file.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp4');
  const fail=(stageName,error)=>{
   const message=error?.message||String(error)||'Unknown error';
   console.error('[Clips:Stage '+stageName+']',error);
   throw new Error('Failed at Stage '+stageName+': '+message);
  };
  try{
   activeStage='A';ST('Stage A · Loading pinned single-thread FFmpeg core');PR(0);
   try{
    const shared=await getSharedFFmpeg();
    ff=shared.ffmpeg;fetchFile=shared.fetchFile;
    ffmpegProgressHandler=event=>{
     const value=Math.max(0,Math.min(1,event.progress||0));
     if(activeStage==='C')PR(Math.round(value*35));
     if(activeStage==='D')PR(35+Math.round(value*35));
    };
    console.info('[Clips:Stage A] Reusing cached FFmpeg instance');
   }catch(error){fail('A',error);}
   activeStage='B';ST('Stage B · Writing and inspecting input');PR(0);
   let hasAudio=false,inputDuration=0,trimStart=0,trimEnd=0,clipDuration=0;
   try{
    await ff.writeFile(inputName,await fetchFile(file));
    try{await ff.exec(['-i',inputName]);}catch{}
    const probe=log.join('\\n');
    const durationMatch=probe.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
    inputDuration=durationMatch?(Number(durationMatch[1])*3600+Number(durationMatch[2])*60+Number(durationMatch[3])):0;
    if(!inputDuration)throw new Error('FFmpeg could not read the input duration or media streams.');
    hasAudio=/Stream #\d+:\d+(?:\([^)]+\))?: Audio:/i.test(probe);
    trimStart=Math.max(0,Math.min(start,inputDuration));
    trimEnd=end>trimStart?Math.min(end,inputDuration):inputDuration;
    clipDuration=Math.max(.1,trimEnd-trimStart);
    console.info('[Clips:Stage B] Input inspected',{duration:inputDuration,hasAudio,trimStart,trimEnd});
   }catch(error){fail('B',error);}
   const convert=async(name,width,bitrate,maxrate,bufsize,stageName)=>{
    activeStage=stageName;ST('Stage '+stageName+' · Converting '+(stageName==='C'?'HIGH':'LOW')); 
    try{
     const args=['-i',inputName];
     if(!hasAudio)args.push('-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=44100');
     args.push('-ss',String(trimStart),'-t',String(clipDuration),'-map','0:v:0');
     if(hasAudio)args.push('-map','0:a:0?');else args.push('-map','1:a:0');
     args.push('-vf','scale='+"'"+'min('+width+',iw)'+"'"+':-2','-c:v','libx264','-profile:v','main','-level:v','4.0','-pix_fmt','yuv420p','-preset','ultrafast','-b:v',bitrate,'-maxrate',maxrate,'-bufsize',bufsize,'-c:a','aac','-b:a','96k','-ar','44100','-ac','2','-movflags','+faststart','-y',name);
     const code=await ff.exec(args);
     if(code!==0)throw new Error('FFmpeg conversion exited with code '+code);
     console.info('[Clips:Stage '+stageName+'] Conversion command completed',name);
     return name;
    }catch(error){fail(stageName,error);}
   };
   const highName=await convert('high.mp4',720,'1500k','1500k','3000k','C');
   PR(35);
   const lowName=await convert('low.mp4',480,'400k','400k','800k','D');
   PR(70);
   activeStage='E';ST('Stage E · Reading output and verifying H.264/AAC'); 
   let high,low,highInfo;
   try{
    const highBytes=await ff.readFile(highName),lowBytes=await ff.readFile(lowName);
    high=new Blob([highBytes],{type:'video/mp4'});low=new Blob([lowBytes],{type:'video/mp4'});
    if(!high.size)throw new Error('HIGH output file is empty.');
    if(!low.size)throw new Error('LOW output file is empty.');
    const probeVideo=document.createElement('video');
    const mainCodecSupport=probeVideo.canPlayType('video/mp4; codecs="avc1.4D0028, mp4a.40.2"');
    if(!mainCodecSupport)throw new Error('This browser cannot play H.264 Main profile MP4 video.');
    const verify=async(blob,label)=>{
     const url=URL.createObjectURL(blob),v=document.createElement('video');
     v.preload='auto';v.muted=true;v.playsInline=true;v.src=url;
     try{
      await new Promise((resolve,reject)=>{
       let metadata=false,canplay=false,settled=false;
       const finish=()=>{if(metadata&&canplay&&!settled){settled=true;clearTimeout(timer);resolve();}};
       const failVideo=()=>{if(!settled){settled=true;clearTimeout(timer);reject(new Error(label+' failed browser decode verification.'));}};
       const timer=setTimeout(()=>{if(!settled){settled=true;reject(new Error(label+' did not become playable within 20 seconds.'));}},20000);
       v.addEventListener('loadedmetadata',()=>{metadata=true;if(!v.videoWidth)failVideo();else finish();},{once:true});
       v.addEventListener('canplay',()=>{canplay=true;finish();},{once:true});
       v.addEventListener('error',failVideo,{once:true});v.load();
      });
      if(!v.videoWidth)throw new Error(label+' has no video dimensions.');
      return {width:v.videoWidth,height:v.videoHeight,duration:v.duration};
     }finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
    };
    highInfo=await verify(high,'HIGH MP4');await verify(low,'LOW MP4');
    console.info('[Clips:Stage E] Output verification passed',{highBytes:high.size,lowBytes:low.size,highInfo});
    PR(80);
   }catch(error){fail('E',error);}
   return {high,low,duration:clipDuration,trimStart,trimEnd,width:highInfo.width,height:highInfo.height};
  }finally{ffmpegProgressHandler=null;ffmpegLogHandler=null;}
 };
 const process=async()=>{
  const started=performance.now(),info=clipInfoRef.current||{};
  const trimStart=Math.max(0,Math.min(start,duration||start)),trimEnd=end>trimStart?Math.min(end,duration||end):duration;
  const fullRange=trimStart<=0.05&&(!duration||trimEnd>=duration-0.05);
  if(info.direct&&fullRange){
   ST('DIRECT · Uploading original without conversion');PR(1);
   const elapsed=performance.now()-started;console.info('[Clips:DIRECT] Original H.264/AAC file selected for direct upload',{size:file.size,duration,elapsedMs:elapsed});
   return {high:file,low:file,duration:Math.max(.1,trimEnd-trimStart),trimStart:0,trimEnd:duration||trimEnd,path:'DIRECT',elapsed};
  }
  if(info.webCodecsReady){
   try{
    ST('WebCodecs · Preparing H.264/AAC');PR(1);
    const {Input,ALL_FORMATS,BlobSource,Output,BufferTarget,Mp4OutputFormat,Conversion}=await import('mediabunny');
    const inputMedia=new Input({formats:ALL_FORMATS,source:new BlobSource(file)});
    const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target:new BufferTarget()});
    const conversion=await Conversion.init({input:inputMedia,output,trim:{start:trimStart,end:trimEnd},video:{codec:'avc',width:720,height:1280,fit:'contain',hardwareAcceleration:'prefer-hardware',forceTranscode:true},audio:{codec:'aac',forceTranscode:true}});
    if(!conversion.isValid)throw new Error('WebCodecs cannot process this video on this device: '+JSON.stringify(conversion.discardedTracks||[]));
    conversion.onProgress=value=>{const pct=Math.max(0,Math.min(94,Math.round((value||0)*94)));PR(pct);ST('WebCodecs · Converting H.264/AAC · '+pct+'%');};
    await conversion.execute();
    const buffer=output.target.buffer;if(!buffer||!buffer.byteLength)throw new Error('WebCodecs produced an empty MP4.');
    const high=new Blob([buffer],{type:'video/mp4'}),elapsed=performance.now()-started;
    if(!high.size)throw new Error('WebCodecs produced an empty MP4.');
    console.info('[Clips:WEBCODECS] Conversion complete',{size:high.size,elapsedMs:elapsed});
    return {high,low:high,duration:Math.max(.1,trimEnd-trimStart),trimStart,trimEnd,path:'WEBCODECS',elapsed};
   }catch(error){console.warn('[Clips:WEBCODECS] Hardware conversion unavailable; trying final FFmpeg fallback.',error);}
  }else{console.warn('[Clips:WEBCODECS] No native WebCodecs decoder for this input; trying final FFmpeg fallback.');}
  ST('Final fallback · Loading converter');PR(0);
  const converted=await processWithFFmpeg();
  const elapsed=performance.now()-started;console.info('[Clips:FFMPEG] Fallback conversion complete',{elapsedMs:elapsed});
  return {...converted,path:'FFMPEG',elapsed};
 };
 const share=async()=>{
  if(!file||busy)return;
  B(true);ER('');
  const publishStarted=performance.now(),id=crypto.randomUUID(),base=user.id+'/'+id+'/',uploaded=[];
  try{
   const out=await process();
   let poster=cover,dims={width:out.width,height:out.height};
   try{
    ST('Preparing thumbnail');PR(95);
    if(!poster){const thumb=await createPosterFromBlob(out.high,Math.min(.5,Math.max(0,out.duration-.05)));poster=thumb.poster;dims={width:thumb.width,height:thumb.height};}
    else if(!dims.width||!dims.height){const thumb=await createPosterFromBlob(out.high,.5);dims={width:thumb.width,height:thumb.height};}
    if(!poster||!dims.width||!dims.height)throw new Error('Could not prepare the Clip thumbnail.');
   }catch(error){console.error('[Clips:thumbnail]',error);throw new Error('Thumbnail failed: '+(error?.message||String(error)));}
   ST('Uploading HIGH and cover');PR(96);
   try{
    const bucket=supabase.storage.from('clips');
    const highPath=base+'high.mp4',posterPath=base+'poster.jpg';
    for(const [name,blob,type] of [['high.mp4',out.high,'video/mp4'],['poster.jpg',poster,'image/jpeg']]){
     const {error}=await bucket.upload(base+name,blob,{contentType:type,cacheControl:'31536000',upsert:false});
     if(error)throw error;uploaded.push(base+name);PR(96+Math.round(uploaded.length/2*3));
    }
    const highURL=bucket.getPublicUrl(highPath).data.publicUrl,posterURL=bucket.getPublicUrl(posterPath).data.publicUrl;
    const scale=Math.min(1,720/dims.width,1280/dims.height);
    const row={id,user_id:user.id,caption,mentions:caption.match(/@[\\w.]+/g)||[],hashtags:caption.match(/#[\\w]+/g)||[],tagged_user_ids:tagged.map(p=>p.id),location:location||null,music_title:music||null,overlays:overlays.map(({kind,value,x,y,color,size})=>({kind,value,x,y,color,size})),trim_start:out.trimStart??0,trim_end:out.trimEnd??out.duration,video_url_high:highURL,video_url_low:highURL,thumbnail_url:posterURL,duration_seconds:out.duration,width:Math.round(dims.width*scale),height:Math.round(dims.height*scale),status:'ready',created_at:new Date().toISOString()};
    const {data:inserted,error}=await supabase.from('clips').insert(row).select('id,status,video_url_high,video_url,playable_video_url,user_id').single();if(error)throw error;if(!inserted?.id)throw new Error('Clip insert returned no row; Share was not confirmed.');const confirmed={...row,...inserted};console.info('[Clips:inserted]',{id:confirmed.id,status:confirmed.status,video_url_high:confirmed.video_url_high,user_id:confirmed.user_id});
    PR(100);const totalMs=Math.round(performance.now()-publishStarted);console.info('[Clips:published]',{path:out.path,elapsedMs:totalMs,conversionMs:Math.round(out.elapsed),fileBytes:out.high.size});
    onPublished({...confirmed,url:confirmed.playable_video_url||confirmed.video_url_high||confirmed.video_url,poster:confirmed.thumbnail_url,is_new_clip:true,processing_path:out.path,processing_ms:totalMs});onClose();
   }catch(error){console.error('[Clips:upload]',error);throw new Error('Upload failed: '+(error?.message||String(error)));}
  }catch(error){
   console.error('[Clips:Share] Publishing failed',error);
   if(uploaded.length){try{const {error:cleanupError}=await supabase.storage.from('clips').remove(uploaded);if(cleanupError)console.error('[Clips:cleanup] Could not remove partial uploads',cleanupError);}catch(cleanupError){console.error('[Clips:cleanup] Could not remove partial uploads',cleanupError);}}
   ER(error?.message||'Publishing failed. Your edits are preserved. Tap Retry.');
  }finally{B(false);}
 };
 const setCoverFrame=async()=>{try{const b=await frameOf(coverVideo.current);if(coverURL.current)URL.revokeObjectURL(coverURL.current);coverURL.current=URL.createObjectURL(b);CV(b)}catch(e){ER(e.message)}};
 return <div className="unitary-clip-composer fixed inset-0 z-[100] flex flex-col bg-black text-white [isolation:isolate]" style={{paddingTop:'env(safe-area-inset-top)',paddingBottom:'env(safe-area-inset-bottom)'}}>
  <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4"><button onClick={back}>{step==='select'?<X/>:<ArrowLeft/>}</button><b>New reel</b>{step==='select'?<button disabled={!file} onClick={()=>S('edit')} className="text-sky-400 disabled:opacity-30">Next</button>:step==='edit'?<button onClick={()=>S('details')} className="text-sky-400">Next</button>:<span/>}</header>
  {step==='select'&&<div className="min-h-0 flex-1 overflow-y-auto"><div className="flex justify-center gap-8 border-b border-white/10 py-3 text-xs font-bold">{['POST','STORY','REEL'].map(tab=><button key={tab} onClick={()=>{MT(tab);clearSelection();leaveCamera();}} className={(mediaTab===tab?'border-b-2 border-white text-white':'text-white/40')+' pb-2'}>{tab}</button>)}</div>{cameraOpen?<div className="relative mx-auto flex aspect-[9/13] max-h-[55vh] items-center justify-center bg-black"><video ref={cameraVideo} autoPlay muted playsInline className="h-full w-full object-cover"/>{cameraError&&<div className="absolute inset-x-4 bottom-4 rounded-xl bg-black/80 p-3 text-center text-sm">{cameraError}<button onClick={()=>{leaveCamera();chooseFile();}} className="mt-3 block w-full rounded-full bg-sky-500 p-3 font-semibold">Select from gallery</button></div>}<button onClick={leaveCamera} className="absolute right-3 top-3 rounded-full bg-black/70 p-2"><X/></button></div>:<div onClick={chooseFile} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseFile();}}} className="relative mx-auto flex aspect-[9/13] max-h-[42vh] cursor-pointer items-center justify-center overflow-hidden bg-[#111]">{preview?<video src={preview} muted loop autoPlay playsInline className="h-full w-full object-cover"/>:<div className="flex flex-col items-center gap-3 text-white/65"><span className="rounded-full bg-white/10 p-5"><Plus size={30}/></span><b>Select a video</b><span className="text-xs">Tap to choose a file from your device</span></div>}{file&&<><div className="absolute bottom-3 left-3 right-12 truncate rounded-lg bg-black/70 px-3 py-2 text-xs">{file.name} · {duration?fmt(duration):'Duration pending'} · {(file.size/1024/1024).toFixed(1)} MB</div><button onClick={e=>{e.stopPropagation();clearSelection();}} className="absolute right-3 top-3 rounded-full bg-black/75 p-2" aria-label="Remove selected video"><X size={18}/></button></>}</div>}<div className="flex items-center justify-between px-4 py-4"><b className="text-sm">Selected</b><button onClick={chooseFile} className="text-sm font-semibold text-sky-400">Choose videos</button></div><div className="grid grid-cols-3 gap-2 px-3"><button onClick={chooseFile} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 text-center"><Plus size={30}/><span className="text-xs">Select from gallery</span></button><button onClick={()=>{CE('');CA(true);}} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5"><Camera size={27}/><span className="text-xs">Camera</span></button>{file&&preview&&<button onClick={()=>S('edit')} className="relative aspect-square overflow-hidden rounded-lg border-2 border-white"><video src={preview} muted playsInline preload="metadata" className="h-full w-full object-cover"/><span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px]">{fmt(duration)}</span></button>}</div><input ref={input} type="file" accept="video/*" className="absolute -left-[9999px] h-px w-px opacity-0" onChange={e=>pick(e.target.files?.[0])}/>{error&&<p className="p-3 text-sm text-rose-300">{error}</p>}</div>}
  {step==='edit'&&file&&<div className="relative min-h-0 flex-1 overflow-hidden"><video ref={video} src={preview} muted={muted} loop autoPlay playsInline onClick={()=>{if(video.current.paused){video.current.play();P(true)}else{video.current.pause();P(false)}}} className="h-full w-full object-cover"/>{overlays.map(o=><div key={o.id} draggable onDragEnd={e=>{const r=e.currentTarget.parentElement.getBoundingClientRect();O(v=>v.map(x=>x.id===o.id?{...x,x:(e.clientX-r.left)/r.width*100,y:(e.clientY-r.top)/r.height*100}:x))}} style={{position:'absolute',left:o.x+'%',top:o.y+'%',transform:'translate(-50%,-50%)',color:o.color,fontSize:o.size,textShadow:'0 2px 8px black'}}>{o.value}<button onClick={()=>O(v=>v.filter(x=>x.id!==o.id))}> ×</button></div>)}<div className="absolute right-3 top-5 flex flex-col gap-3">{[[Music2,'Music','music'],[Sticker,'Sticker','sticker'],[Type,'Aa','text'],[Download,'Download','download'],[muted?VolumeX:Volume2,'Mute','mute']].map(([I,n,k])=><button key={k} onClick={()=>{if(k==='mute')M(v=>!v);else if(k==='download'){const a=document.createElement('a');a.href=preview;a.download='unitary-clip-preview.mp4';a.click()}else PN(k)}} className="flex flex-col items-center gap-1 text-xs"><span className="rounded-full bg-black/70 p-3"><I size={19}/></span>{n}</button>)}</div><div className="absolute bottom-5 left-4 right-4 flex justify-between"><button onClick={()=>PN('trim')} className="rounded-full bg-black/70 px-4 py-3"><Scissors className="mr-2 inline" size={16}/>Trim</button><button onClick={()=>S('details')} className="rounded-full bg-sky-500 px-6 py-3 font-bold">Next</button></div>{panel&&<div className="absolute inset-x-0 bottom-0 max-h-[48%] overflow-y-auto rounded-t-3xl bg-[#151515] p-4 pb-8"><div className="mb-3 flex justify-between"><b>{panel==='trim'?'Trim video':panel==='text'?'Add text':panel==='sticker'?'Stickers':'Choose music'}</b><button onClick={()=>PN('')}><X/></button></div>{panel==='trim'&&<><label className="text-xs">Start {fmt(start)}<input className="w-full" type="range" min="0" max={Math.max(.1,end-.5)} step=".1" value={start} onChange={e=>A(+e.target.value)}/></label><label className="text-xs">End {fmt(end)}<input className="w-full" type="range" min={start+.5} max={duration} step=".1" value={end} onChange={e=>E(+e.target.value)}/></label><p className="text-xs">Selected {fmt(end-start)}</p><button onClick={()=>PN('')} className="mt-3 text-sky-400">Done</button></>}{panel==='text'&&<><input value={draft} onChange={e=>DR(e.target.value)} placeholder="Type text" className="w-full rounded-xl bg-white/10 p-3"/><div className="my-3 flex gap-3">{['#ffffff','#ff4d8d','#ffd166','#60a5fa','#000000'].map(c=><button key={c} onClick={()=>CO(c)} style={{background:c}} className="h-7 w-7 rounded-full"/>)}</div><input type="range" min="14" max="54" value={size} onChange={e=>SI(+e.target.value)}/><button onClick={()=>addOverlay(draft,'text')} className="block w-full rounded-xl bg-sky-500 p-3">Add text</button></>}{panel==='sticker'&&<div className="grid grid-cols-5 gap-3 text-3xl">{'😀 😂 🥳 ❤️ ✨ 🔥 🌈 🌟 💯 🎉 🦋 🌙'.split(' ').map(e=><button key={e} onClick={()=>addOverlay(e,'sticker')}>{e}</button>)}</div>}{panel==='music'&&<><input value={musicSearch} onChange={e=>MS(e.target.value)} placeholder="Search tracks" className="w-full rounded-xl bg-white/10 p-3"/>{TRACKS.filter(t=>t.toLowerCase().includes(musicSearch.toLowerCase())).map(t=><button key={t} onClick={()=>U(t)} className="block w-full border-b border-white/10 p-3 text-left">{t}{music===t?' ✓':''}</button>)}<p className="text-xs text-white/50">Track is saved as metadata, not mixed into the video.</p></>}</div>}</div>}
  {step==='details'&&file&&<div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4"><div className="flex gap-3"><textarea value={caption} onChange={e=>C(e.target.value)} rows={5} placeholder="Add a caption..." className="min-w-0 flex-1 rounded-xl bg-white/5 p-3 text-sm"/><div className="relative h-36 w-24 shrink-0 bg-white/10"><video src={preview} muted className="h-full w-full object-cover"/><button onClick={()=>PN('cover')} className="absolute bottom-0 inset-x-0 bg-black/70 p-2 text-[10px]">Edit cover</button></div></div><div className="my-3 flex gap-2"><button onClick={()=>{C(v=>v+'@');PN('tags');}}>Mention</button><button onClick={()=>C(v=>v+'#')}>Hashtag</button></div><button onClick={()=>PN('tags')} className="flex justify-between border-b border-white/10 py-4 text-sm"><span><Users className="mr-2 inline"/>Tag people {tagged.length}</span>›</button><label className="flex gap-3 border-b border-white/10 py-4 text-sm"><MapPin/><input value={location} onChange={e=>L(e.target.value)} placeholder="Add location" className="min-w-0 flex-1 bg-transparent"/></label><button onClick={()=>PN('music')} className="flex justify-between border-b border-white/10 py-4 text-sm"><span><Music2 className="mr-2 inline"/>{music||'Add music'}</span>›</button><p className={'mt-3 text-center text-xs '+(videoReadiness==='direct'?'text-emerald-300':videoReadiness==='checking'?'text-white/60':'text-amber-300')}>{videoReadiness==='direct'?'Ready to post · DIRECT upload':videoReadiness==='checking'?'Checking video compatibility…':videoReadiness==='convert'?'This video needs converting, may take a while.': ''}</p>{converterDownload&&videoReadiness==='convert'&&<p className="mt-1 text-center text-[11px] text-white/45">Fallback converter: {converterDownload==='Converter cached'?'ready': 'Downloading converter… '+converterDownload}</p>}<button onClick={share} disabled={busy||videoReadiness==="checking"} className="mt-auto rounded-full bg-sky-500 py-4 font-bold disabled:opacity-50">{busy?<><LoaderCircle className="mr-2 inline animate-spin"/>{stage}… {progress}%</>:'Share'}</button>{error&&<p className="mt-3 text-sm text-rose-300">{error}</p>}</div>}
  {panel==='cover'&&step==='details'&&<div className="absolute inset-0 z-30 flex flex-col bg-black p-4"><div className="flex justify-between"><b>Edit cover</b><button onClick={()=>PN('')}><X/></button></div><video ref={coverVideo} src={preview} muted playsInline onLoadedMetadata={e=>e.currentTarget.currentTime=coverTime} onSeeked={setCoverFrame} className="my-4 max-h-[70vh] w-full flex-1 object-contain"/><input type="range" min="0" max={duration} step=".1" value={coverTime} onChange={e=>{CT(+e.target.value);coverVideo.current.currentTime=+e.target.value}}/><button onClick={()=>PN('')} className="mt-4 rounded-full bg-sky-500 p-3">Use cover</button></div>}
  {panel==='tags'&&step==='details'&&<div className="absolute inset-0 z-30 flex flex-col bg-[#101010] p-4"><div className="flex justify-between"><b>Tag people</b><button onClick={()=>PN('')}><X/></button></div><div className="my-3 flex items-center gap-2 rounded-xl bg-white/10 px-3"><Search size={16}/><input value={query} onChange={e=>searchUsers(e.target.value)} placeholder="Search username" className="min-w-0 flex-1 bg-transparent p-3"/></div>{users.map(p=><button key={p.id} onClick={()=>T(v=>v.some(x=>x.id===p.id)?v.filter(x=>x.id!==p.id):[...v,p])} className="flex items-center gap-3 p-3 text-left"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-700">{p.username?.[0]?.toUpperCase()}</span>@{p.username}{tagged.some(x=>x.id===p.id)&&<Check/>}</button>)}<button onClick={()=>PN('')} className="mt-auto rounded-full bg-sky-500 p-3">Done · {tagged.length}</button></div>}
 </div>
}
