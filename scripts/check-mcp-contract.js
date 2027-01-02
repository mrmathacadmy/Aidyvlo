const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const gateway = fs.readFileSync(path.join(root, "supabase/functions/mcp-gateway/index.ts"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const connector = fs.readFileSync(path.join(root, "supabase/functions/connector-gateway/index.ts"), "utf8");
const rateLimitMigration = fs.readFileSync(path.join(root, "supabase/migrations/20261231_durable_rate_limiting.sql"), "utf8");
const hardenedRateLimitMigration = fs.readFileSync(path.join(root, "supabase/migrations/20270102_rate_limit_search_path_hardening.sql"), "utf8");
const webSearch = fs.readFileSync(path.join(root, "supabase/functions/web-search/index.ts"), "utf8");
const webSearchRateLimitMigration = fs.readFileSync(path.join(root, "supabase/migrations/20270103_web_search_rate_limit_scope.sql"), "utf8");
const webSearchTableScopeMigration = fs.readFileSync(path.join(root, "supabase/migrations/20270104_rate_limit_web_search_table_scope.sql"), "utf8");
const deployWorkflow = fs.readFileSync(path.join(root, ".github/workflows/deploy-edge-functions.yml"), "utf8");

const checks = [
  ["Live web search validates the signed-in Aidyvlo user", /supabase\.auth\.getUser\(jwt\)/.test(webSearch) ? /getUser/ : /$^/],
  ["Live web search keeps the provider key server-side", /BRAVE_SEARCH_API_KEY/.test(webSearch) && !/BRAVE_SEARCH_API_KEY/.test(app) ? /BRAVE_SEARCH_API_KEY/ : /$^/],
  ["Live web search enforces strict Safe Search and HTTPS results", /safesearch", "strict"/.test(webSearch) && /url\.protocol !== "https:"/.test(webSearch) ? /safesearch/ : /$^/],
  ["Live web search uses bounded timeout and per-user rate limiting", /AbortSignal\.timeout\(12000\)/.test(webSearch) && /p_scope: "web-search", p_limit: 12/.test(webSearch) ? /web-search/ : /$^/],
  ["Live web search streams request and provider bodies under hard byte limits", /readLimitedBody\(req\.body, 4096\)/.test(webSearch) && /readLimitedBody\(response\.body, 1_000_000\)/.test(webSearch) && /reader\.cancel/.test(webSearch) ? /readLimitedBody/ : /$^/],
  ["Chat sends live search context and displays saved source links", /webContext/.test(app) && /sources: webSources/.test(app) && /chat-resources-toggle/.test(app) ? /webContext/ : /$^/],
  ["Rate limiter RPC and table constraint permit the web-search scope", /web-search/.test(webSearchRateLimitMigration) && /connector-gateway/.test(webSearchRateLimitMigration) && /mcp-gateway/.test(webSearchRateLimitMigration) && /add constraint rate_limit_windows_scope_check/i.test(webSearchTableScopeMigration) && /web-search/.test(webSearchTableScopeMigration) ? /web-search/ : /$^/],
  ["All Edge Functions handle CORS preflight before custom JWT validation", [gateway, connector, webSearch].every(source => source.indexOf('req.method === "OPTIONS"') >= 0 && source.indexOf('req.method === "OPTIONS"') < source.indexOf("auth.getUser(jwt)")) ? /OPTIONS/ : /$^/],
  ["Manual deploy workflow preserves in-function JWT validation", /--no-verify-jwt/.test(deployWorkflow) && /SUPABASE_ACCESS_TOKEN/.test(deployWorkflow) ? /--no-verify-jwt/ : /$^/],
  ["Gateway validates the signed-in Aidyvlo user", /supabase\.auth\.getUser\(jwt\)/],
  ["Gateway requires HTTPS", /url\.protocol !== "https:"/],
  ["Gateway enforces an exact host allowlist", /AIDYVLO_MCP_ALLOWED_HOSTS/],
  ["Gateway rejects redirects", /redirect: "error"/],
  ["Both gateways send no-store and nosniff headers", /Cache-Control.*no-store/.test(gateway) && /X-Content-Type-Options.*nosniff/.test(gateway) && /Cache-Control.*no-store/.test(connector) && /X-Content-Type-Options.*nosniff/.test(connector) ? /Cache-Control.*no-store/ : /$^/],
  ["Rejected origins are not reflected in CORS headers", !/not approved\." }, 403, origin\)/.test(gateway) && !/not approved\." }, 403, origin\)/.test(connector) ? /not approved/ : /$^/],
  ["Both gateways enforce exact browser origin allowlists", /AIDYVLO_ALLOWED_ORIGINS/.test(gateway) && /AIDYVLO_ALLOWED_ORIGINS/.test(connector) ? /AIDYVLO_ALLOWED_ORIGINS/ : /$^/],
  ["MCP request and tool argument sizes are bounded", /128_000/.test(gateway) && /64_000/.test(gateway) ? /128_000/ : /$^/],
  ["MCP response size and timeout are bounded", /1_000_000/.test(gateway) && /AbortSignal\.timeout\(20000\)/.test(gateway) ? /1_000_000/ : /$^/],
  ["Connector outbound calls have timeouts and reject redirects", /AbortSignal\.timeout\(15000\)/.test(connector) && /redirect: "error"/.test(connector) ? /AbortSignal\.timeout\(15000\)/ : /$^/],
  ["Connector errors are sanitized", /Connector request failed\. Check function logs\./.test(connector) ? /Connector request failed/ : /$^/],
  ["Connector gateway requires server-side confirmation for write actions", /writeActions\.has\(action\) && body\?\.confirmed !== true/.test(connector) ? /writeActions/ : /$^/],
  ["Connector tokens are read from the active Supabase session", /sessionData\.session\?\.provider_token/.test(app) ? /provider_token/ : /$^/],
  ["Provider tokens are not written directly to browser localStorage", !/localStorage\.setItem\([^,]+,[^)]*(?:provider_token|providerToken)/i.test(app) ? /localStorage/ : /$^/],
  ["Connector gateway does not log provider token values", !/console\.(?:log|info|warn|error)\([^;]*(?:provider_token|providerToken)/i.test(connector) ? /console/ : /$^/],
  ["Connector client confirms writes and protects trusted fields", /window\.confirm\("Aidyvlo ko /.test(app) && /\.\.\.payload, connector, action, provider_token: providerToken/.test(app) ? /CONNECTOR_WRITE_ACTIONS/ : /$^/],
  ["Connector client and server write-action allowlists match", (() => { const get = (source, name) => { const match = source.match(new RegExp(name + " = new Set\\(\\[([\\s\\S]*?)\\]\\)")); return match ? [...match[1].matchAll(/"([^"]+)"/g)].map(item => item[1]).sort().join(",") : ""; }; return get(app, "CONNECTOR_WRITE_ACTIONS") === get(connector, "writeActions") && get(app, "CONNECTOR_WRITE_ACTIONS") !== ""; })() ? /writeActions/ : /$^/],
  ["Both gateways call the durable per-user rate limiter", /aidyvlo_consume_rate_limit/.test(gateway) && /aidyvlo_consume_rate_limit/.test(connector) ? /aidyvlo_consume_rate_limit/ : /$^/],
  ["Rate limiter uses authenticated identity and atomic upsert", rateLimitMigration.includes("auth.uid()") && rateLimitMigration.toLowerCase().includes("on conflict (user_id, scope, window_start)") ? /auth/ : /$^/],
  ["Rate limiter execution is not granted to anonymous users", rateLimitMigration.toLowerCase().includes("revoke all on function public.aidyvlo_consume_rate_limit(text, integer, integer) from public, anon") ? /revoke/ : /$^/],
  ["Hardened rate limiter excludes public from SECURITY DEFINER search_path", /set search_path = pg_catalog, aidyvlo_private/i.test(hardenedRateLimitMigration) ? /pg_catalog/ : /$^/],
  ["Hardened rate limiter rejects null and out-of-range inputs", /p_scope is null/i.test(hardenedRateLimitMigration) && /p_limit is null/i.test(hardenedRateLimitMigration) && /p_window_seconds is null/i.test(hardenedRateLimitMigration) ? /p_scope is null/ : /$^/],
  ["Gateway discovers MCP tools", /"tools\/list"/],
  ["Gateway calls MCP tools", /"tools\/call"/],
  ["Gateway restricts tools to the approved list", /approvedTools\.includes/],
  ["Gateway requires confirmation for write tools", /body\?\.confirmed !== true/],
  ["Chat can discover MCP tools", /action: "list_tools"/],
  ["Chat can invoke MCP tools", /action: "call_tool"/],
  ["Chat asks before running write tools", /window\.confirm\("MCP tool/]
];

let failed = false;
for (const [label, pattern] of checks) {
  const ok = pattern.test(gateway + "\n" + app + "\n" + connector + "\n" + webSearch + "\n" + rateLimitMigration + "\n" + hardenedRateLimitMigration + "\n" + webSearchRateLimitMigration + "\n" + webSearchTableScopeMigration + "\n" + deployWorkflow);
  process.stdout.write((ok ? "[OK] " : "[FAIL] ") + label + "\n");
  if (!ok) failed = true;
}
if (/;\\n\s+const allowed/.test(gateway)) {
  process.stderr.write("[FAIL] Malformed escaped newline found in MCP gateway.\n");
  failed = true;
}
if (failed) process.exit(1);
process.stdout.write("\nMCP gateway contract checks passed. This is a static check, not a live server test.\n");
