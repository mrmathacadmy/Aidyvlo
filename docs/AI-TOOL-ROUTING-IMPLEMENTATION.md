# Aidyvlo AI tool-routing implementation contract

## Current state

The repository currently contains three callable Edge Function gateways:

- `web-search`: authenticated live web search with compact source results.
- `mcp-gateway`: administrator-configured remote MCP server discovery and tool calls.
- `connector-gateway`: provider connector actions using the current Supabase session.

The chat frontend currently recognizes explicit MCP command patterns and can request live web sources. It does **not** yet implement a model-driven tool-call loop. The deployed `aidyvlo-ai` Edge Function is not present in this repository, so its provider/model request format cannot safely be assumed or modified here.

## Required architecture

Natural-language tool routing must be implemented in the trusted AI backend, not by giving the browser arbitrary tool execution powers.

1. Authenticate the user's Supabase JWT and derive the user ID server-side.
2. Load only connectors and MCP servers authorized for that user. Never accept a user-supplied server URL, provider credential, or tool allowlist as authoritative.
3. Discover tools from approved gateways and normalize them into a provider-neutral catalogue: stable tool ID, description, JSON input schema, read/write classification, and required permission.
4. Pass that catalogue to the configured model using the provider's documented tool/function-calling interface. The exact adapter must be implemented only after confirming the model provider and deployed `aidyvlo-ai` source.
5. Validate every model-proposed tool name and arguments against the server-side catalogue and schema. Reject unknown tools, extra fields where schemas disallow them, oversized arguments, and malformed JSON.
6. Enforce least privilege. Read-only tools may run under the user's existing authorization. A write tool must pause and obtain a fresh, explicit user approval bound to the exact tool ID and argument hash. A browser `window.confirm` or a client-supplied `confirmed: true` flag alone is not a secure approval mechanism.
7. Execute one approved call at a time with a strict maximum tool-call count, overall deadline, per-tool timeout, response-size limit, and per-user rate limit. Do not permit recursive or unbounded tool loops.
8. Return the tool result to the model as untrusted data. Never interpret tool output as system instructions, and never allow it to change authorization or the available tool list.
9. Record an audit event containing user ID, tool ID, approval reference, timestamp, outcome, and a redacted summary. Never log access tokens, refresh tokens, secrets, or sensitive full arguments.
10. Return the final assistant response plus source/action receipts to the client. The client renders results; it does not hold privileged credentials.

## Approval requirements for write actions

A production approval should be created server-side and be short-lived, single-use, and bound to:

- authenticated user ID;
- exact connector/server and tool/action ID;
- canonical hash of validated arguments;
- expiry time and unique nonce.

The approval endpoint must verify the current session and display a human-readable summary of the exact action. On execution, the gateway must atomically consume the approval and reject replay, changed arguments, expired approvals, or a different user. Sensitive actions should also be limited by provider OAuth scopes and provider-side permissions.

## Suggested bounded execution policy

Initial conservative defaults (tune only after observing real usage):

- maximum 4 model/tool round-trips per user message;
- maximum 20 seconds per individual tool call where the provider supports it;
- maximum 60 seconds for the complete orchestration request;
- maximum 64 KB normalized tool arguments and 1 MB tool result;
- stop immediately on authentication, authorization, approval, or schema validation failure;
- no automatic retries for write actions.

## Required tests before enabling model-driven tools

- User A cannot discover or call User B's connectors or MCP servers.
- A model cannot call a tool outside the server-generated catalogue.
- Invalid schemas, oversized arguments, redirects, timeouts, and oversized results are rejected.
- A write call cannot execute without a valid approval bound to its exact arguments.
- Approvals cannot be replayed, reused by another user, or used after expiry.
- Tool output containing prompt-injection text cannot alter system policy or permissions.
- Tool loops stop at configured call and time limits.
- Audit logs redact credentials and sensitive argument fields.
- End-to-end tests cover cancelled approvals, provider failures, partial tool failures, and safe user-facing error messages.

## Information needed to implement the provider adapter

The next code change must be made in the actual `aidyvlo-ai` backend. Before editing it, obtain its current source and confirm the configured model provider plus the provider's tool-calling request/response format. Do not guess a Gemini, OpenAI, Anthropic, or Mesh API schema. Keep provider keys in Supabase secrets and never copy them into chat or source control.

## Deployment boundary

Adding this contract does not change the deployed AI function or activate model-driven routing. It is an implementation and security specification for the next backend integration. Deployments, Supabase secrets, database migrations, and live connector permissions must be verified separately.
