const functions = require("firebase-functions");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const admin = require("firebase-admin");
const { AccessToken, RoomServiceClient } = require("livekit-server-sdk");

admin.initializeApp();
const db = admin.firestore();
const LIVEKIT_API_KEY = defineSecret("LIVEKIT_API_KEY");
const LIVEKIT_API_SECRET = defineSecret("LIVEKIT_API_SECRET");
const LIVEKIT_URL = defineString("LIVEKIT_URL");

exports.createGroupCallToken = onRequest({
  region: "us-central1",
  cors: ["https://jjkay123-ctrl.github.io"],
  secrets: [LIVEKIT_API_KEY, LIVEKIT_API_SECRET],
  timeoutSeconds: 30,
  memory: "256MiB"
}, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST required." });
  try {
    const authHeader = req.get("Authorization") || "";
    const match = authHeader.match(/^Bearer (.+)$/);
    if (!match) return res.status(401).json({ error: "Sign in is required." });
    const decoded = await admin.auth().verifyIdToken(match[1]);
    const groupId = String((req.body || {}).groupId || "");
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(groupId)) return res.status(400).json({ error: "Invalid group ID." });
    const groupSnap = await db.collection("groups").doc(groupId).get();
    if (!groupSnap.exists) return res.status(404).json({ error: "Group not found." });
    const group = groupSnap.data() || {};
    if (!Array.isArray(group.members) || !group.members.includes(decoded.uid)) {
      return res.status(403).json({ error: "Join this group before entering its call." });
    }
    const apiKey = LIVEKIT_API_KEY.value();
    const apiSecret = LIVEKIT_API_SECRET.value();
    const serverUrl = LIVEKIT_URL.value();
    if (!serverUrl || !apiKey || !apiSecret) return res.status(503).json({ error: "Group calling service is not configured yet." });
    const roomName = "unitary-group-" + groupId;
    const roomService = new RoomServiceClient(serverUrl, apiKey, apiSecret);
    try {
      await roomService.createRoom({ name: roomName, emptyTimeout: 600, maxParticipants: 50 });
    } catch (roomError) {
      // A room may already exist because another member started the call.
      if (!String(roomError.message || "").toLowerCase().includes("already exists")) throw roomError;
    }
    const token = new AccessToken(apiKey, apiSecret, {
      identity: decoded.uid,
      name: String(group.displayName || group.name || "Unitary member").slice(0, 50),
      ttl: "2h"
    });
    token.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true });
    return res.status(200).json({ serverUrl, token: await token.toJwt(), roomName, maxParticipants: 50 });
  } catch (error) {
    console.error("createGroupCallToken failed:", error);
    return res.status(500).json({ error: "Unable to prepare the group call." });
  }
});
