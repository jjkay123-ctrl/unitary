/* Unitary group voice/video calling via the authenticated Appwrite-to-LiveKit token service. */
(()=>{"use strict";
 let room=null,liveKitPromise=null;
 const $=id=>document.getElementById(id);
 const status=text=>{const el=$("groupCallStatus");if(el)el.textContent=text};
 const media=$("groupCallMedia");
 function getLiveKit(){if(!liveKitPromise)liveKitPromise=import("https://esm.sh/livekit-client@2.9.6");return liveKitPromise}
 function attach(track){const el=track.attach();el.autoplay=true;el.playsInline=true;el.className=track.kind==="video"?"group-call-video":"group-call-audio";if(media)media.append(el)}
 window.UnitaryGroupCalls={
  async join(groupId,type,user){
   if(room)await this.leave();
   if(!groupId||!user?.uid)throw new Error("Open a group and sign in before starting a call.");
   if(!window.UNITARY_CALL_TOKEN)throw new Error("Secure calling service is still loading. Refresh and try again.");
   status("Checking group membership…");
   const data=await window.UNITARY_CALL_TOKEN({groupId:String(groupId),type:type==="video"?"video":"voice"});
   const {Room,RoomEvent}=await getLiveKit();
   const next=new Room({adaptiveStream:true,dynacast:true});
   next.on(RoomEvent.TrackSubscribed,track=>attach(track));
   next.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>el.remove()));
   next.on(RoomEvent.Disconnected,()=>{if(room===next)status("Group call disconnected.")});
   room=next;
   status("Connecting to group call…");
   try{
    await next.connect(data.serverUrl,data.token);
    await next.localParticipant.setMicrophoneEnabled(true);
    if(type==="video")await next.localParticipant.setCameraEnabled(true);
    if(media){media.replaceChildren();for(const publication of next.localParticipant.trackPublications.values())if(publication.track)attach(publication.track)}
    const paint=()=>status("Connected · "+next.numParticipants+" participant(s) · maximum 50");
    paint();next.on(RoomEvent.ParticipantConnected,paint);next.on(RoomEvent.ParticipantDisconnected,paint);
    return true;
   }catch(e){room=null;await next.disconnect().catch(()=>{});status("Could not join the group call.");throw e}
  },
  async leave(){
   const active=room;room=null;if(active)await active.disconnect();
   if(media)media.replaceChildren();status("You left the group call.");return true;
  }
 };
})();