import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = (origin?: string) => ({
  ...(origin ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
});
const json = (body: unknown, status = 200, origin?: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers(origin), "Content-Type": "application/json" } });

Deno.serve(async req => {
  const origin = req.headers.get("Origin") || undefined;
  const allowedOrigins = (Deno.env.get("AIDYVLO_ALLOWED_ORIGINS") || "").split(",").map(v => v.trim()).filter(Boolean);
  if (origin && (!allowedOrigins.length || !allowedOrigins.includes(origin))) return json({ success: false, error: "Website origin is not approved." }, 403);
  const respond = (body: unknown, status = 200) => json(body, status, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return respond({ success: false, error: "Method not allowed." }, 405);
  if (!(req.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return respond({ success: false, error: "Content-Type must be application/json." }, 415);
  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return respond({ success: false, error: "Authentication required." }, 401);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const searchKey = Deno.env.get("BRAVE_SEARCH_API_KEY");
    if (!supabaseUrl || !anonKey || !searchKey) return respond({ success: false, error: "Web search service is not configured yet." }, 503);
    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: "Bearer " + jwt } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await supabase.auth.getUser(jwt);
    if (authError || !userData.user) return respond({ success: false, error: "Invalid or expired Aidyvlo session." }, 401);
    const { data: allowed, error: rateError } = await supabase.rpc("aidyvlo_consume_rate_limit", { p_scope: "web-search", p_limit: 12, p_window_seconds: 60 });
    if (rateError) return respond({ success: false, error: "Search rate limiter is unavailable. Please retry later." }, 503);
    if (allowed !== true) return respond({ success: false, error: "Search limit reached. Please wait a minute." }, 429);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 4096) return respond({ success: false, error: "Search request is too large." }, 413);
    let body: any;
    try { body = JSON.parse(raw); } catch { return respond({ success: false, error: "Invalid JSON." }, 400); }
    const query = typeof body?.query === "string" ? body.query.trim().slice(0, 600) : "";
    if (!query) return respond({ success: false, error: "Enter a search query." }, 400);
    const country = body.country === "IN" ? "IN" : "ALL";
    const searchLang = body.search_lang === "hi" ? "hi" : "en";
    const endpoint = new URL("https://api.search.brave.com/res/v1/web/search");
    endpoint.searchParams.set("q", query);
    endpoint.searchParams.set("country", country);
    endpoint.searchParams.set("search_lang", searchLang);
    endpoint.searchParams.set("count", "6");
    endpoint.searchParams.set("safesearch", "strict");
    const response = await fetch(endpoint, { headers: { Accept: "application/json", "X-Subscription-Token": searchKey }, redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!response.ok) return respond({ success: false, error: response.status === 429 ? "Search provider is busy. Try again shortly." : "Live web search is temporarily unavailable." }, response.status === 429 ? 429 : 502);
    const rawResult = await response.text();
    if (new TextEncoder().encode(rawResult).length > 1_000_000) return respond({ success: false, error: "Search response exceeded the safety limit." }, 502);
    const parsed = JSON.parse(rawResult);
    const results = (Array.isArray(parsed?.web?.results) ? parsed.web.results : []).slice(0, 6).flatMap((item: any) => {
      try {
        const url = new URL(String(item.url || ""));
        if (url.protocol !== "https:") return [];
        return [{ title: String(item.title || "Web resource").slice(0, 180), url: url.href, description: String(item.description || "").slice(0, 320), domain: url.hostname.slice(0, 100) }];
      } catch { return []; }
    });
    return respond({ success: true, results });
  } catch (error) {
    console.error("Web search failed:", (error instanceof Error ? error.message : String(error)).slice(0, 180));
    return respond({ success: false, error: "Live web search failed. Please try again." }, 500);
  }
});
