# Aidyvlo Security Baseline

This document records implemented safeguards and the remaining work. It is not a penetration-test report or a claim that the application is fully secure.

## Implemented in the repository

- Edge gateways validate the Aidyvlo Supabase JWT with `auth.getUser` before processing requests.
- Browser origins are checked against the exact comma-separated `AIDYVLO_ALLOWED_ORIGINS` allowlist. Unknown origins are rejected and are not reflected in CORS responses.
- Gateways accept POST JSON only and reject other content types.
- Request bodies are bounded (128 KB for MCP, 600 KB for the connector gateway).
- MCP server destinations must use HTTPS and an administrator-controlled exact hostname allowlist. Redirects are rejected.
- MCP tools must be explicitly allowlisted; configured write tools require a server-checked confirmation flag.
- Connector write actions also require a server-checked `confirmed` flag. The browser confirmation dialog is a user-consent UX safeguard, not cryptographic proof of consent or a defense against a compromised browser/session; enforce provider scopes and server-side authorization for sensitive operations.
- Outbound connector/MCP calls have timeouts; response sizes are bounded.
- JSON responses include `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
- The frontend reads provider access tokens from the active Supabase Auth session and does not explicitly write them to app-owned localStorage keys. However, Supabase Auth session persistence may retain provider token fields in the browser's configured session storage; this is **not** an encrypted server-side token vault. Do not treat the current connector token flow as production-grade credential isolation.
- Static regression checks cover key gateway security contracts and reject common unsafe DOM sinks in `index.html`, `app.js`, `modules.js`, and `automation.js`.

## Required deployment configuration

Set these as Supabase Edge Function secrets on **both** `connector-gateway` and `mcp-gateway`:

- `AIDYVLO_ALLOWED_ORIGINS`: exact origins only, comma-separated. Example format: `https://your-real-domain.example`. Do not include URL paths or trailing slashes. Add each real preview/production origin that should be allowed.
- Keep `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and other required Supabase runtime settings configured by the platform.

For `mcp-gateway`, also configure:

- `AIDYVLO_MCP_ALLOWED_HOSTS`: exact approved MCP hostnames only.
- `AIDYVLO_MCP_SERVERS`: administrator-controlled JSON registry. Store bearer credentials only as Supabase secrets; never in GitHub source or chat.

Deploy the updated Edge Functions after reviewing the source. A GitHub commit does not deploy the functions automatically.

## Remaining production-security work

- The deployed functions and secrets must be verified in the actual Supabase project; this repository alone cannot prove deployment state.
- Durable per-user rate limiting is implemented in the repository using an atomic database function for the connector and MCP gateways. Apply the migration and verify it in the deployed Supabase project. Per-IP edge/WAF limiting is still recommended.
- RLS and explicit browser-role grants are defined for the three workspace tables in the repository migrations. Apply all migrations and audit every live public table; test cross-user isolation before launch.
- Review Supabase Auth password policy, email verification, session lifetime, leaked-password protection, and redirect URL allowlists.
- Replace browser-carried provider tokens with a server-side, per-user encrypted OAuth token vault (including refresh/revocation lifecycle) before treating connectors as production-ready. The current gateway accepts a provider token supplied by the authenticated browser session.
- Add a strict Content Security Policy and other static-site response headers at the actual hosting provider. The hosting provider is not identified in this repository, so do not add a guessed platform config.
- Dependabot weekly updates and an npm audit CI check for high/critical dependency advisories are configured. Add and commit a package lockfile to make dependency resolution reproducible; enable GitHub secret scanning/push protection where available.
- GitHub Dependency Review requires the repository Dependency Graph. Until it is enabled, the review workflow reports its prerequisite step instead of failing every pull request. Enable Dependency Graph in repository Settings → Security & analysis, then set the Actions repository variable `AIDYVLO_DEPENDENCY_GRAPH_ENABLED=true`.
- Perform independent security testing before storing sensitive customer data or opening public access.

## Incident response

If a credential is exposed, revoke/rotate it at its provider, update the corresponding Supabase secret, redeploy the affected function, and inspect provider/Supabase logs. Never paste secrets into issues, commits, or chat.
