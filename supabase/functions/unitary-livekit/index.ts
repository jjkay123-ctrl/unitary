import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { AccessToken } from "npm:livekit-server-sdk@2.9.6";

const APPWRITE_ENDPOINT = "https://sgp.cloud.appwrite.io/v1";
const APPWRITE_PROJECT = "6b15246600225c07055d";
const ALLOWED_ORIGIN = "https://unitary.runs-at.dev";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function hashId(value: string) {
  const s = String(value || "");
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(s)) return s;
  let h1 = 2166136261, h2 = 2246822519;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ s.charCodeAt(i), 3266489917);
  }
  return "d" + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

function rowId(collection: string, id: string, parentId: string | null = null) {
  return hashId(collection + "|" + String(parentId || "") + "|" + String(id));
}

async function identify(req: Request) {
  const match = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Response("Sign in is required.", { status: 401 });
  const response = await fetch(APPWRITE_ENDPOINT + "/account", {
    headers: { "X-Appwrite-Project": APPWRITE_PROJECT, "X-Appwrite-JWT": match[1] },
  });
  if (!response.ok) throw new Response("Your Unitary session has expired. Please sign in again.", { status: 401 });
  const user = await response.json();
  if (!user?.$id) throw new Response("Could not verify your Unitary account.", { status: 401 });
  return { uid: String(user.$id), jwt: match[1] };
}

async function readRow(collection: string, id: string, jwt: string) {
  const endpoint = APPWRITE_ENDPOINT + "/tablesdb/unitary_main/tables/unitary_documents/rows/" + encodeURIComponent(rowId(collection, id));
  const response = await fetch(endpoint, {
    headers: { "X-Appwrite-Project": APPWRITE_PROJECT, "X-Appwrite-JWT": jwt },
  });
  if (!response.ok) return null;
  const row = await response.json();
  if (row.collectionName !== collection) return null;
  try {
    const stored = JSON.parse(row.payload || "{}");
    return stored.data || stored;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && origin !== ALLOWED_ORIGIN) return reply({ error: "Origin not allowed." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  try {
    const { uid, jwt } = await identify(req);
    const body = await req.json();
    const channelId = typeof body.channelId === "string" ? body.channelId.trim() : "";
    const role = body.role === "publisher" ? "publisher" : "viewer";

    if (!channelId || channelId.length > 128 || !/^[A-Za-z0-9._-]+$/.test(channelId)) {
      return reply({ error: "A valid channel ID is required." }, 400);
    }

    const channel = await readRow("channels", channelId, jwt);
    if (!channel) return reply({ error: "Channel not found or you do not have access." }, 404);

    const isOwner = String(channel.uid || channel.owner || "") === uid;
    if (role === "publisher" && !isOwner) {
      return reply({ error: "Only the channel owner can start a broadcast." }, 403);
    }
    if (role === "viewer" && !isOwner) {
      const subscription = await readRow("channel_subscriptions", channelId + "_" + uid, jwt);
      if (!subscription || String(subscription.uid || "") !== uid ||
          String(subscription.channelId || "") !== channelId) {
        return reply({ error: "Subscribe to this channel before joining its live stream." }, 403);
      }
    }
    if (role === "viewer" && channel.isLive !== true) {
      return reply({ error: "This channel is not live right now." }, 409);
    }

    const apiKey = Deno.env.get("LIVEKIT_API_KEY");
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    const serverUrl = Deno.env.get("LIVEKIT_URL");
    if (!apiKey || !apiSecret || !serverUrl) {
      return reply({ error: "LiveKit credentials are not configured in Supabase yet." }, 503);
    }
    if (!/^wss:\/\//.test(serverUrl)) {
      return reply({ error: "The LiveKit server URL must start with wss://." }, 500);
    }

    const roomName = "unitary_channel_" + hashId(channelId);
    const token = new AccessToken(apiKey, apiSecret, {
      identity: uid,
      ttl: "10m",
      metadata: JSON.stringify({ appwriteUserId: uid, channelId, role }),
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: role === "publisher",
      canSubscribe: true,
      canPublishData: true,
    });

    return reply({ token: await token.toJwt(), serverUrl, roomName, role });
  } catch (error) {
    if (error instanceof Response) return reply({ error: await error.text() }, error.status);
    console.error("unitary-livekit error:", error);
    return reply({ error: "Could not create a LiveKit access token." }, 500);
  }
});
