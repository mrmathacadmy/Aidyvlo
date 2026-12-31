# Aidyvlo Remote MCP Gateway

This function is an administrator-configured remote MCP bridge. It is not a public arbitrary-URL proxy and it does not automatically make every connector in the directory live.

## What it supports

- Authenticated Aidyvlo users (Supabase JWT validation).
- Administrator-approved remote MCP server registry.
- MCP initialization and `tools/list` discovery.
- MCP `tools/call` execution for explicitly allowlisted tools.
- Write-tool confirmation gate (`confirmed: true` required).
- HTTPS-only server endpoints; credentials are supplied as function environment configuration, never in a browser request.

## Configure

1. Deploy `supabase/functions/mcp-gateway/index.ts` as the Supabase Edge Function named `mcp-gateway`.
2. In Supabase Edge Function secrets, set `AIDYVLO_MCP_ALLOWED_HOSTS` to a comma-separated list of exact approved hostnames (for example `mcp.example.com`). The gateway rejects every host not on this list and does not follow redirects.
3. Set `AIDYVLO_MCP_SERVERS` to a JSON object. Example with a placeholder only:

```json
{
  "example-readonly": {
    "url": "https://YOUR-APPROVED-MCP-SERVER.example/mcp",
    "bearerToken": "STORE_REAL_TOKEN_AS_A_SUPABASE_SECRET_VALUE",
    "allowedTools": ["search_documents", "list_items"],
    "writeTools": []
  }
}
```

4. Set `AIDYVLO_ALLOWED_ORIGINS` to the exact Aidyvlo website origin(s), comma-separated, such as `https://your-domain.example`. Browser requests are rejected unless their Origin exactly matches this list. Include the preview and production origins you actually use.
5. Replace the placeholder URL/token using a server you control or have permission to use. Do not commit real tokens to GitHub or send them in chat.
6. Keep `allowedTools` limited to the exact tools approved for this project. Tools absent from that list cannot be discovered or called through this gateway.
7. Add write-capable tool names to `writeTools` only when required. The caller must obtain clear user confirmation and pass `confirmed: true`. Requests are capped at 128 KB, tool arguments at 64 KB, remote responses at 1 MB, and remote calls time out after 20 seconds.
8. Test with a non-sensitive read-only MCP server first.

## Request contract

Call the function with the user's Supabase session (Supabase client functions invoke supplies the Authorization header):

Discover tools:

```json
{ "server_id": "example-readonly", "action": "list_tools" }
```

Call an approved read-only tool:

```json
{
  "server_id": "example-readonly",
  "action": "call_tool",
  "tool_name": "search_documents",
  "arguments": { "query": "sample" }
}
```

Call an approved write tool only after a user confirmation step:

```json
{
  "server_id": "example-readonly",
  "action": "call_tool",
  "tool_name": "create_document",
  "arguments": { "title": "Draft" },
  "confirmed": true
}
```

The same `AIDYVLO_ALLOWED_ORIGINS` secret is required by the existing `connector-gateway` function too. Configure it on both deployed functions. Both gateways reject unknown browser origins; the MCP gateway also caps requests at 128 KB, arguments at 64 KB, responses at 1 MB, and remote calls at 20 seconds. The connector gateway caps request bodies at 600 KB and outbound Google/Microsoft calls at 15 seconds, rejects redirects, and returns sanitized errors.

## Important current limitations

- This gateway is a backend foundation. The current Aidyvlo chat UI has not yet been wired to discover and invoke arbitrary MCP tools through this function.
- The registry is environment-configured by an administrator; users cannot add arbitrary server URLs.
- OAuth authorization and refresh-token storage are provider-specific and are not implemented by this generic gateway.
- Remote MCP servers must support the Streamable HTTP JSON-RPC transport used by this client. Legacy stdio-only servers cannot be connected directly from an Edge Function.
- This function does not provide a general sandbox for untrusted MCP servers. Only connect trusted servers and allowlist individual tools.
- Deploying the GitHub file is not the same as deploying it to Supabase.

## Safety model

- User authentication is checked before any MCP request.
- Only administrator-configured HTTPS endpoints are contacted.
- Tools must be allowlisted.
- Tools classified as writes require an explicit confirmation flag.
- Keep server credentials in Supabase secrets; never store them in localStorage or expose them to the browser.
