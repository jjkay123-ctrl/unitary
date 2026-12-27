import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, PhoneOff, Video, LoaderCircle } from 'lucide-react';
import { Room, RoomEvent } from 'livekit-client';
import { supabase } from './supabaseClient.js';

function VideoTile({ track, muted = false, label }) {
  const videoRef = useRef(null);
  useEffect(() => {
    const element = videoRef.current;
    if (!element || !track) return;
    track.attach(element);
    return () => { track.detach(element); };
  }, [track]);
  return <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-2xl bg-black/70">
    <video ref={videoRef} autoPlay playsInline muted={muted} className="h-full w-full object-cover"/>
    {label && <span className="absolute bottom-2 left-2 rounded-lg bg-black/55 px-2 py-1 text-xs">{label}</span>}
  </div>;
}

function AudioTile({ track }) {
  const audioRef = useRef(null);
  useEffect(() => {
    const element = audioRef.current;
    if (!element || !track) return;
    track.attach(element);
    return () => { track.detach(element); };
  }, [track]);
  return <audio ref={audioRef} autoPlay playsInline />;
}

export default function CallOverlay({ call, peer, onEnd }) {
  const roomRef = useRef(null);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState('');
  const [localVideo, setLocalVideo] = useState(null);
  const [remoteTracks, setRemoteTracks] = useState([]);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(call.call_type === 'video');
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    let mounted = true;
    let room;
    const connect = async () => {
      try {
        const { data, error: tokenError } = await supabase.functions.invoke('unitary-calls-supabase', {
          body: call.group_id
            ? { action: 'group-token', groupCallId: call.id }
            : { action: 'token', callId: call.id }
        });
        if (tokenError || data?.error || !data?.token || !data?.serverUrl) {
          throw new Error(data?.error || tokenError?.message || 'Could not connect to this call.');
        }
        room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;
        const syncTracks = () => {
          const tracks = [];
          for (const participant of room.remoteParticipants.values()) {
            for (const publication of participant.trackPublications.values()) {
              if (publication.track) tracks.push({ key: participant.identity + ':' + publication.track.sid, track: publication.track, kind: publication.kind, identity: participant.identity });
            }
          }
          if (mounted) setRemoteTracks(tracks);
        };
        room.on(RoomEvent.TrackSubscribed, syncTracks);
        room.on(RoomEvent.TrackUnsubscribed, syncTracks);
        room.on(RoomEvent.ParticipantConnected, syncTracks);
        room.on(RoomEvent.ParticipantDisconnected, syncTracks);
        room.on(RoomEvent.Disconnected, () => { if (mounted) setError('The call connection ended.'); });
        await room.connect(data.serverUrl, data.token);
        await room.localParticipant.setMicrophoneEnabled(true);
        if (call.call_type === 'video') await room.localParticipant.setCameraEnabled(true);
        if (!mounted) { await room.disconnect(); return; }
        const publication = Array.from(room.localParticipant.videoTrackPublications.values())[0];
        setLocalVideo(publication?.track || null);
        syncTracks();
        setConnecting(false);
      } catch (err) {
        if (mounted) { setError(err?.message || 'Unable to connect. Check microphone and camera permissions.'); setConnecting(false); }
      }
    };
    connect();
    return () => {
      mounted = false;
      if (roomRef.current) {
        roomRef.current.removeAllListeners();
        roomRef.current.disconnect();
        roomRef.current = null;
      }
    };
  }, [call.id, call.call_type]);

  const toggleMic = async () => {
    const next = !micOn;
    try { await roomRef.current?.localParticipant.setMicrophoneEnabled(next); setMicOn(next); }
    catch (err) { setError(err?.message || 'Could not change microphone.'); }
  };
  const toggleCamera = async () => {
    const next = !cameraOn;
    try {
      await roomRef.current?.localParticipant.setCameraEnabled(next);
      setCameraOn(next);
      const publication = Array.from(roomRef.current?.localParticipant.videoTrackPublications.values() || [])[0];
      setLocalVideo(publication?.track || null);
    } catch (err) { setError(err?.message || 'Could not change camera.'); }
  };
  const hangUp = async () => {
    if (ending) return;
    setEnding(true);
    try { await roomRef.current?.disconnect(); } catch { /* the call may already be disconnected */ }
    await onEnd();
  };

  const remoteVideos = remoteTracks.filter(item => item.kind === 'video');
  const remoteAudio = remoteTracks.filter(item => item.kind === 'audio').map(item => item.track);
  return <div className="fixed inset-0 z-[100] flex h-[100dvh] w-screen items-stretch justify-stretch overflow-hidden bg-black p-0" role="dialog" aria-modal="true" aria-label={call.call_type === 'video' ? 'Video call' : 'Voice call'}>
    <div className="flex h-[100dvh] w-full max-w-none flex-col overflow-hidden bg-[#10091f] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="z-10 flex items-center justify-between border-b border-white/10 px-4 py-4">
        <div><p className="font-semibold">{peer?.display_name || peer?.username || 'Unitary member'}</p><p className="text-xs text-purple-100/55">{call.call_type === 'video' ? 'Video call' : 'Voice call'}</p></div>
        <span className="text-xs text-purple-100/55">{connecting ? 'Connecting…' : error ? 'Connection issue' : 'Connected'}</span>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {call.call_type === 'video' ? <>
          {remoteVideos.length
            ? <div className="absolute inset-0 grid grid-cols-1 gap-1 p-1 sm:grid-cols-2">{remoteVideos.map((item,index)=><VideoTile key={item.key} track={item.track} label={call.group_id ? 'Participant '+(index+1) : (peer?.display_name || 'Participant')}/>)}</div>
            : <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-violet-950 to-black text-center text-sm text-purple-100/60"><div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 text-3xl font-bold">{String(peer?.display_name || peer?.username || 'U').slice(0,1).toUpperCase()}</div><p>{peer?.display_name || peer?.username || 'Unitary member'}</p><p className="mt-2">{connecting ? 'Connecting video…' : 'Waiting for participants…'}</p></div>}
          <div className="absolute bottom-5 right-4 z-10 h-36 w-28 overflow-hidden rounded-2xl border border-white/30 bg-black shadow-xl sm:bottom-6 sm:right-6 sm:h-48 sm:w-36">
            {localVideo && cameraOn ? <VideoTile track={localVideo} muted label="You"/> : <div className="flex h-full items-center justify-center text-center text-xs text-white/65">Camera off</div>}
          </div>
        </> : <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-violet-950 via-[#10091f] to-black p-8 text-center"><div className="mb-5 flex h-28 w-28 items-center justify-center rounded-full border border-purple-200/20 bg-purple-500/20 text-4xl font-bold">{String(peer?.display_name || peer?.username || 'U').slice(0,1).toUpperCase()}</div><p className="text-xl font-semibold">{peer?.display_name || peer?.username || 'Unitary member'}</p><p className="mt-3 text-sm text-purple-100/55">{connecting ? 'Connecting your call…' : 'Voice call in progress'}</p></div>}
        {remoteAudio.map((track,index)=><AudioTile key={track.sid || index} track={track}/>)}
      </div>
      {error && <p role="alert" className="mx-4 mb-2 rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
      <footer className="flex items-center justify-center gap-5 border-t border-white/10 px-4 py-6">
        <button onClick={toggleMic} disabled={connecting} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'} className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 disabled:opacity-40">{micOn ? <Mic/> : <MicOff/>}</button>
        {call.call_type === 'video' && <button onClick={toggleCamera} disabled={connecting} aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'} className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 disabled:opacity-40">{cameraOn ? <Camera/> : <CameraOff/>}</button>}
        <button onClick={hangUp} disabled={ending} aria-label="End call" className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white disabled:opacity-50"><PhoneOff/></button>
      </footer>
    </div>
  </div>;
}
