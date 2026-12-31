import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = (origin?: string) => ({
  ...(origin ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
});

const json = (body: unknown, status = 200, origin?: string) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
});

type ServerConfig = {
  url: string;
  bearerToken?: string;
  allowedTools?: string[];
  writeTools?: string[];
};

function parseRegistry(): Record<string, ServerConfig> {
  const raw = Deno.env.get("AIDYVLO_MCP_SERVERS") || "{}";
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("AIDYVLO_MCP_SERVERS must be a JSON object.");
  return parsed as Record<string, ServerConfig>;
}

function safeServerUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("MCP server URLs must use HTTPS.");
  if (url.username || url.password) throw new Error("Credentials must not be embedded in MCP URLs.");
  if (["localhost", "127.0.0.1", "::1"].includes(url.hostname) || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local")) {
    throw new Error("Local MCP servers are not allowed.");
  }
  const allowedHosts = (Deno.env.get("AIDYVLO_MCP_ALLOWED_HOSTS") || "").split(",").map(host => host.trim().toLowerCase()).filter(Boolean);
  if (!allowedHosts.includes(url.hostname.toLowerCase())) throw new Error("MCP server host is not in AIDYVLO_MCP_ALLOWED_HOSTS.");
  return url;
}

async function mcpRequest(config: ServerConfig, method: string, params?: unknown, sessionId?: string, notification = false) {
  const url = safeServerUrl(config.url);
  const headers = new Headers({
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
  });
  if (config.bearerToken) headers.set("Authorization", "Bearer " + config.bearerToken);
  if (sessionId) headers.set("Mcp-Session-Id", sessionId);

  const response = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", ...(notification ? {} : { id: crypto.randomUUID() }), method, ...(params === undefined ? {} : { params }) }),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("MCP server returned HTTP " + response.status + ".");
  const nextSession = response.headers.get("Mcp-Session-Id") || sessionId;
  const type = response.headers.get("content-type") || "";
  const raw = await response.text();
  if (raw.length > 1_000_000) throw new Error("MCP response exceeded the 1 MB safety limit.");
  let payload: any = null;
  if (type.includes("text/event-stream")) {
    const dataLines = raw.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trim());
    for (const line of dataLines) { try { const parsed = JSON.parse(line); if (parsed.id) payload = parsed; } catch (_) {} }
  } else {
    try { payload = raw ? JSON.parse(raw) : null; } catch (_) { throw new Error("MCP server returned invalid JSON."); }
  }
  if (payload?.error) throw new Error(String(payload.error.message || "MCP JSON-RPC error."));
  return { payload, sessionId: nextSession };
}

async function initialize(config: ServerConfig) {
  const init = await mcpRequest(config, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "Aidyvlo", version: "1.0.0" },
  });
  await mcpRequest(config, "notifications/initialized", undefined, init.sessionId || undefined, true).catch(() => null);
  return init.sessionId;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || undefined;
  const allowedOrigins = (Deno.env.get("AIDYVLO_ALLOWED_ORIGINS") || "").split(",").map(value => value.trim()).filter(Boolean);
  if (origin && (!allowedOrigins.length || !allowedOrigins.includes(origin))) return json({ success: false, error: "Website origin is not approved." }, 403);
  const respond = (body: unknown, status = 200) => json(body, status, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond({ success: false, error: "Method not allowed." }, 405);
  if (!(req.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return respond({ success: false, error: "Content-Type must be application/json." }, 415);
  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return respond({ success: false, error: "Aidyvlo login required." }, 401);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) return respond({ success: false, error: "Supabase function environment is incomplete." }, 500);
    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: "Bearer " + jwt } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await supabase.auth.getUser(jwt);
    if (authError || !userData.user) return respond({ success: false, error: "Invalid Aidyvlo session." }, 401);
    
    const { data: rateAllowed, error: rateError } = await supabase.rpc("aidyvlo_consume_rate_limit", {
      p_scope: "mcp-gateway",
      p_limit: 20,
      p_window_seconds: 60,
    });
    if (rateError) {
      console.error("Rate limiter unavailable:", rateError.message.slice(0, 200));
      return respond({ success: false, error: "Security rate limiter is unavailable. Please retry later." }, 503);
    }
    if (rateAllowed !== true) {
      return respond({ success: false, error: "Too many requests. Please wait one minute and try again." }, 429);
    }

    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).length > 128_000) return respond({ success: false, error: "Request body exceeds the 128 KB safety limit." }, 413);
    let body: any;
    try { body = JSON.parse(rawBody); } catch (_) { return respond({ success: false, error: "Request body must be valid JSON." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return respond({ success: false, error: "Invalid request body." }, 400);
    const serverId = String(body?.server_id || "");
    const action = String(body?.action || "");
    const registry = parseRegistry();
    const config = registry[serverId];
    if (!config || typeof config.url !== "string") return respond({ success: false, error: "MCP server is not in the administrator-approved registry." }, 404);

    const sessionId = await initialize(config);
    if (action === "list_tools") {
      const result = await mcpRequest(config, "tools/list", {}, sessionId || undefined);
      const tools = Array.isArray(result.payload?.result?.tools) ? result.payload.result.tools : [];
      const approvedTools = Array.isArray(config.allowedTools) ? config.allowedTools : [];
      const allowed = tools.filter((tool: any) => approvedTools.includes(String(tool.name)));
      return respond({ success: true, server_id: serverId, tools: allowed.map((tool: any) => ({
        name: String(tool.name || ""),
        description: String(tool.description || "").slice(0, 1200),
        inputSchema: tool.inputSchema || { type: "object", properties: {} },
        requires_confirmation: Array.isArray(config.writeTools) && config.writeTools.includes(String(tool.name)),
      })) });
    }

    if (action === "call_tool") {
      const toolName = String(body?.tool_name || "");
      const args = body?.arguments && typeof body.arguments === "object" && !Array.isArray(body.arguments) ? body.arguments : {};
      if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(toolName)) return respond({ success: false, error: "Invalid MCP tool name." }, 400);
      if (new TextEncoder().encode(JSON.stringify(args)).length > 64_000) return respond({ success: false, error: "Tool arguments exceed the 64 KB safety limit." }, 413);
      if (!toolName || !Array.isArray(config.allowedTools) || !config.allowedTools.includes(toolName)) {
        return respond({ success: false, error: "This MCP tool is not approved for Aidyvlo." }, 403);
      }
      const isWrite = Boolean(config.writeTools?.includes(toolName));
      if (isWrite && body?.confirmed !== true) return respond({ success: false, needs_confirmation: true, error: "User confirmation is required before this write action." }, 409);
      const result = await mcpRequest(config, "tools/call", { name: toolName, arguments: args }, sessionId || undefined);
      const toolResult = result.payload?.result;
      if (toolResult?.isError) return respond({ success: false, error: "MCP tool reported an execution error.", details: toolResult.content || [] }, 502);
      return respond({ success: true, server_id: serverId, tool_name: toolName, result: toolResult || null });
    }

    return respond({ success: false, error: "Unsupported MCP gateway action." }, 400);
  } catch (error) {
    // Keep remote server details out of public error responses; log only a short diagnostic server-side.
    console.error("MCP gateway request failed:", error instanceof Error ? error.message.slice(0, 300) : "unknown error");
    return respond({ success: false, error: "MCP request failed. Check the server configuration and function logs." }, 502);
  }
});
