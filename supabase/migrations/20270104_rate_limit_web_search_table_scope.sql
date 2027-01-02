-- The live web-search function uses the shared durable limiter.
-- Extend the table-level constraint as well as the RPC's scope validation.
alter table aidyvlo_private.rate_limit_windows
  drop constraint if exists rate_limit_windows_scope_check;

alter table aidyvlo_private.rate_limit_windows
  add constraint rate_limit_windows_scope_check
  check (scope in ('connector-gateway', 'mcp-gateway', 'web-search'));
