/* Group calls require a server-issued LiveKit token. The old Firebase
   Cloud Function has intentionally been disconnected during the Supabase move.
   Configure a Supabase Edge Function with server-side LiveKit secrets before enabling. */
window.UnitaryGroupCalls = {
  async join() {
    throw new Error("Group calls are temporarily unavailable while their secure Supabase token service is being configured. Personal voice/video calls use the Supabase migration.");
  },
  async leave() {
    const box = document.getElementById("groupCallMedia");
    if (box) box.replaceChildren();
  }
};