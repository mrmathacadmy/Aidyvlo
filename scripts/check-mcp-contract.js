const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const gateway = fs.readFileSync(path.join(root, "supabase/functions/mcp-gateway/index.ts"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

const checks = [
  ["Gateway validates the signed-in Aidyvlo user", /supabase\.auth\.getUser\(jwt\)/],
  ["Gateway requires HTTPS", /url\.protocol !== "https:"/],
  ["Gateway enforces an exact host allowlist", /AIDYVLO_MCP_ALLOWED_HOSTS/],
  ["Gateway rejects redirects", /redirect: "error"/],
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
  const ok = pattern.test(gateway + "\n" + app);
  process.stdout.write((ok ? "[OK] " : "[FAIL] ") + label + "\n");
  if (!ok) failed = true;
}
if (/;\\n\s+const allowed/.test(gateway)) {
  process.stderr.write("[FAIL] Malformed escaped newline found in MCP gateway.\n");
  failed = true;
}
if (failed) process.exit(1);
process.stdout.write("\nMCP gateway contract checks passed. This is a static check, not a live server test.\n");
