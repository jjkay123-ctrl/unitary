import { Room, RoomEvent, Track } from "https://esm.sh/livekit-client@2.15.6";

let room = null;
const byId = id => document.getElementById(id);
const endpoint = "https://us-central1-unitary-ce608.cloudfunctions.net/createGroupCallToken";

async function join(groupId, type, user) {
  if (!user) throw new Error("Sign in before joining a group call.");
  if (room) await leave();
  const idToken = await user.getIdToken();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
    body: JSON.stringify({ groupId })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The group-call service is not ready.");
  room = new Room({ adaptiveStream: true, dynacast: true });
  const mediaBox = byId("groupCallMedia");
  const status = byId("groupCallStatus");
  const attach = (track, participant) => {
    const element = track.attach();
    if (track.kind === Track.Kind.Video) {
      element.playsInline = true;
      element.autoplay = true;
    }
    element.dataset.participant = participant.identity;
    mediaBox.appendChild(element);
  };
  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => attach(track, participant));
  room.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
    track.detach().forEach(el => el.remove());
  });
  room.on(RoomEvent.ParticipantDisconnected, participant => {
    mediaBox.querySelectorAll('[data-participant="' + CSS.escape(participant.identity) + '"]').forEach(el => el.remove());
  });
  room.on(RoomEvent.Disconnected, () => { if (status) status.textContent = "Call disconnected."; });
  await room.connect(data.serverUrl, data.token);
  await room.localParticipant.setMicrophoneEnabled(true);
  if (type === "video") {
    await room.localParticipant.setCameraEnabled(true);
    for (const publication of room.localParticipant.videoTrackPublications.values()) {
      if (publication.track) attach(publication.track, room.localParticipant);
    }
  }
  if (status) status.textContent = "Connected · " + room.remoteParticipants.size + " other participant(s). Up to 50 people can join.";
  room.on(RoomEvent.ParticipantConnected, () => {
    if (status) status.textContent = "Connected · " + (room.remoteParticipants.size + 1) + " participants including you.";
  });
}

async function leave() {
  if (room) {
    await room.disconnect();
    room = null;
  }
  const mediaBox = byId("groupCallMedia");
  if (mediaBox) mediaBox.replaceChildren();
}

window.UnitaryGroupCalls = { join, leave };
