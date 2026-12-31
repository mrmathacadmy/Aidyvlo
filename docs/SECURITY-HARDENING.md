# Aidyvlo Security Hardening Plan

Security is layered. Passing code checks does not prove that a deployed website is secure or guarantee that it cannot be attacked.

## Implemented in the repository

- Both connector and MCP Edge Functions validate the signed-in Supabase user.
- Browser origins are checked against the exact `AIDYVLO_ALLOWED_ORIGINS` secret; no wildcard CORS response is used.
- MCP endpoints require HTTPS, exact administrator-approved hostnames, and reject redirects.
- MCP tools are individually allowlisted; write tools require a server-side confirmation flag.
- Request, tool-argument, and remote-response sizes are bounded.
- External calls have timeouts and reject redirects.
- Connector errors returned to browsers are sanitized.
- GitHub Actions runs JavaScript syntax checks, security-contract checks, and Deno type checks on pushes and pull requests.

## Required deployment settings

Configure `AIDYVLO_ALLOWED_ORIGINS` on BOTH deployed Edge Functions:
- `connector-gateway`
- `mcp-gateway`

Use only exact origins, including scheme and port where relevant, e.g. `https://aidyvlo.example`. Do not add broad wildcards. Add a preview origin only if it is actively needed.

For the MCP function, also configure:
- `AIDYVLO_MCP_ALLOWED_HOSTS`: exact trusted hostnames only.
- `AIDYVLO_MCP_SERVERS`: administrator-approved MCP servers and their minimal tool allowlists.

Never put service-role keys, provider refresh tokens, MCP bearer tokens, or other server secrets in frontend code, GitHub commits, browser storage, or chat messages.

## Supabase dashboard hardening still required

1. Enable email confirmation and multi-factor authentication where supported.
2. Set a strong minimum password policy and enable leaked-password protection if available on the project plan.
3. Enable CAPTCHA / abuse protection for signup and login, and configure authentication rate limits.
4. Review every exposed table and enable Row Level Security (RLS). Policies must scope user-owned rows to `auth.uid()`; do not rely on frontend checks.
5. Keep the Supabase service-role key server-side only. The browser may use only the publishable/anon key with RLS enabled.
6. Review OAuth redirect URLs and provider scopes; request only the minimum scopes needed.
7. Configure backups and periodically test restoring them.

## Remaining engineering work before calling the system production-hardened

- Add persistent per-user and per-IP rate limits for AI and connector Edge Functions.
- Add an audit log for connector actions, tool calls, permission decisions, and failures without storing tokens or private message contents.
- Add a server-side OAuth token vault and refresh lifecycle; do not accept long-lived provider credentials from arbitrary browser payloads.
- Review database RLS policies against the actual schema and test cross-user access denial.
- Configure deployment-host security headers: Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy, and a restrictive Permissions-Policy.
- Run dependency scanning and an independent security review before public launch.

## Verification status

GitHub Actions workflow `Aidyvlo security checks` verifies source syntax, gateway security contracts, and Deno type checking. These are automated code checks only; they do not replace production deployment testing, RLS review, penetration testing, or a security audit.
