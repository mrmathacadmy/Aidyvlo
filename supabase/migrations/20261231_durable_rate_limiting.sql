-- Durable, atomic per-user rate limiting for Aidyvlo Edge Functions.
-- Apply once in the Supabase SQL Editor for the Aidyvlo project.

create schema if not exists aidyvlo_private;
revoke all on schema aidyvlo_private from public, anon, authenticated;

create table if not exists aidyvlo_private.rate_limit_windows (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('connector-gateway', 'mcp-gateway')),
  window_start bigint not null,
  hits integer not null check (hits > 0),
  primary key (user_id, scope, window_start)
);

revoke all on aidyvlo_private.rate_limit_windows from public, anon, authenticated;

create or replace function public.aidyvlo_consume_rate_limit(
  p_scope text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, aidyvlo_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_window_start bigint;
  v_hits integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_scope not in ('connector-gateway', 'mcp-gateway')
     or p_limit < 1 or p_limit > 120
     or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'Invalid rate limit parameters';
  end if;

  v_window_start := floor(extract(epoch from clock_timestamp()) / p_window_seconds)::bigint * p_window_seconds;

  insert into aidyvlo_private.rate_limit_windows(user_id, scope, window_start, hits)
  values (v_user_id, p_scope, v_window_start, 1)
  on conflict (user_id, scope, window_start)
  do update set hits = aidyvlo_private.rate_limit_windows.hits + 1
  returning hits into v_hits;

  -- Opportunistic cleanup of expired windows for this user and scope.
  delete from aidyvlo_private.rate_limit_windows
   where user_id = v_user_id
     and scope = p_scope
     and window_start < v_window_start - (p_window_seconds * 2);

  return v_hits <= p_limit;
end;
$$;

revoke all on function public.aidyvlo_consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.aidyvlo_consume_rate_limit(text, integer, integer) to authenticated;
