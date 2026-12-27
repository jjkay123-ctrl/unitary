import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST required" }), { status: 405, headers: corsHeaders });

  const apiKey = req.headers.get("apikey") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  let configuredKeys: Record<string, string> = {};
  try { configuredKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); } catch { configuredKeys = {}; }
  const acceptedKeys = [...Object.values(configuredKeys), serviceRoleKey].filter(Boolean);
  if (!apiKey || !acceptedKeys.includes(apiKey)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }

  const url = Deno.env.get("SUPABASE_URL");
  if (!url || !serviceRoleKey) return new Response(JSON.stringify({ error: "Cleanup service is not configured" }), { status: 500, headers: corsHeaders });

  const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const cutoff = new Date().toISOString();
  const { data: expired, error: selectError } = await supabase
    .from("statuses")
    .select("id, media_url, thumbnail_url")
    .lte("expires_at", cutoff)
    .order("expires_at", { ascending: true })
    .limit(500);

  if (selectError) return new Response(JSON.stringify({ error: selectError.message }), { status: 500, headers: corsHeaders });
  if (!expired?.length) return new Response(JSON.stringify({ deleted: 0, message: "No expired Memos" }), { status: 200, headers: corsHeaders });

  const paths = expired.flatMap((row) => [row.media_url, row.thumbnail_url].filter((p): p is string => typeof p === "string" && p.length > 0));
  if (paths.length) {
    const { error } = await supabase.storage.from("status").remove(paths);
    if (error) return new Response(JSON.stringify({ deleted: 0, error: "Storage cleanup failed; expired rows were retained for retry.", details: error.message }), { status: 503, headers: corsHeaders });
  }

  const ids = expired.map((row) => row.id);
  const { error: deleteError, count } = await supabase
    .from("statuses")
    .delete({ count: "exact" })
    .in("id", ids);
  if (deleteError) return new Response(JSON.stringify({ deleted: 0, error: deleteError.message }), { status: 500, headers: corsHeaders });

  return new Response(JSON.stringify({ deleted: count ?? ids.length, examined: ids.length }), { status: 200, headers: corsHeaders });
});
