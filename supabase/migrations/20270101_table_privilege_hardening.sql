-- Explicit SQL privilege hardening for Aidyvlo user-owned workspace tables.
-- Apply after the earlier module-history, commerce, and module-items migrations.
-- RLS remains the row-level boundary; these grants only define table-level access.

alter table public.aidyvlo_module_history enable row level security;
alter table public.aidyvlo_commerce_products enable row level security;
alter table public.aidyvlo_module_items enable row level security;

revoke all on table public.aidyvlo_module_history from anon;
revoke all on table public.aidyvlo_commerce_products from anon;
revoke all on table public.aidyvlo_module_items from anon;

grant select, insert, update, delete on table public.aidyvlo_module_history to authenticated;
grant select, insert, update, delete on table public.aidyvlo_commerce_products to authenticated;
grant select, insert, update, delete on table public.aidyvlo_module_items to authenticated;

-- Keep the rate-limit storage inaccessible directly to browser roles.
revoke all on schema aidyvlo_private from public, anon, authenticated;
revoke all on table aidyvlo_private.rate_limit_windows from public, anon, authenticated;

-- The only browser-role entry point is the SECURITY DEFINER function, which
-- derives the user identity from auth.uid() and validates the requested scope.
revoke all on function public.aidyvlo_consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.aidyvlo_consume_rate_limit(text, integer, integer) to authenticated;
