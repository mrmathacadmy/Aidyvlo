# Aidyvlo live web search setup

The chat UI now requests a live web search for normal text-chat prompts and attaches up to six compact, expandable source links beneath the assistant reply. Image, video, audio, and explicit connector/MCP command flows do not trigger this search.

## Required setup

1. Create a Brave Search API account and API key. The API key is a secret; never put it in frontend JavaScript, HTML, or GitHub.
2. In the Supabase project, add the Edge Function secret `BRAVE_SEARCH_API_KEY` with the key value.
3. Confirm `AIDYVLO_ALLOWED_ORIGINS` contains the exact production website origin (scheme + host, no path) for this function.
4. Deploy the function:
   ```sh
   supabase functions deploy web-search --no-verify-jwt
   ```
5. Apply the migrations in order. After the existing rate-limit hardening migrations, apply both `20270103_web_search_rate_limit_scope.sql` and `20270104_rate_limit_web_search_table_scope.sql`. The latter updates the table-level constraint as well as the RPC, so web-search requests are not rejected by the database.
6. Test while signed in: ask a normal factual question. A small “Sources (N)” control should appear under the assistant response; tap it to reveal source names and open a source in a new tab.

## Database migration order

Apply these SQL files in the Supabase SQL Editor, in this exact order:

1. `20261231_durable_rate_limiting.sql`
2. `20270101_table_privilege_hardening.sql`
3. `20270102_rate_limit_search_path_hardening.sql`
4. `20270103_web_search_rate_limit_scope.sql`
5. `20270104_rate_limit_web_search_table_scope.sql`

The fifth migration updates the database table constraint to accept the `web-search` scope. Do not skip it; changing the RPC alone is not sufficient.

## Deploy from GitHub Actions (phone-friendly)

A manual deployment workflow is available at **Actions → Deploy Aidyvlo Edge Functions → Run workflow**.

Before using it, the project owner (or an authorized adult managing the project) must add a GitHub Actions repository secret named `SUPABASE_ACCESS_TOKEN`. Configure the GitHub `production` environment with required reviewers and deployment branch restrictions so a trusted reviewer approves production deployments. The workflow only runs deployments from `main`. Create/manage that token only in the Supabase dashboard; never paste it into chat, source files, or a GitHub issue. The workflow targets the Aidyvlo Supabase project configured in the workflow and lets the operator choose `web-search`, `mcp-gateway`, `connector-gateway`, or `all`.

This deploys function code only. It does **not** create provider secrets or apply SQL migrations. Configure `BRAVE_SEARCH_API_KEY` and `AIDYVLO_ALLOWED_ORIGINS` in Supabase Edge Function secrets separately, then apply the database migrations in the documented order.


The deployment uses `--no-verify-jwt` because each function handles CORS preflight before checking the user's JWT itself with Supabase Auth. Keep the in-function `auth.getUser(jwt)` check enabled; never remove it. This flag is not permission to accept unauthenticated POST requests.

## Behavior and safeguards

- Requires a valid Aidyvlo Supabase user session.
- Uses the Brave Web Search API from the server-side Edge Function.
- API key stays in Supabase secrets; no browser-side provider key.
- Strict Safe Search, India targeting, HTTPS-only result links, bounded query/result sizes, 12 requests per user per minute, 12-second timeout, and redirects disabled.
- Search is best-effort: if the provider is not configured or temporarily unavailable, chat still attempts to answer without live sources.
- Source snippets are context for the AI, not proof that every claim is correct. Users should open important sources and verify them.
- Provider account activation, pricing, and free credits can change. Check Brave's current dashboard before enabling paid usage.

## Important

A GitHub commit does not deploy a Supabase Edge Function or configure its secrets. The live search feature will not work until the function is deployed and the secret and allowed origin are configured.
