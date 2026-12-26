-- Aidyvlo universal saved workspace records for all non-commerce modules
-- Run once in Supabase SQL Editor for project ffmkdvmoyaostffoqkop.

create extension if not exists pgcrypto;

create table if not exists public.aidyvlo_module_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id text not null,
  module_name text not null,
  title text not null,
  content text not null default '',
  item_type text not null default 'note',
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists aidyvlo_module_items_user_module_updated_idx
  on public.aidyvlo_module_items(user_id, module_id, updated_at desc);

alter table public.aidyvlo_module_items enable row level security;

drop policy if exists "Users can read own module items" on public.aidyvlo_module_items;
create policy "Users can read own module items"
  on public.aidyvlo_module_items for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add own module items" on public.aidyvlo_module_items;
create policy "Users can add own module items"
  on public.aidyvlo_module_items for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own module items" on public.aidyvlo_module_items;
create policy "Users can update own module items"
  on public.aidyvlo_module_items for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own module items" on public.aidyvlo_module_items;
create policy "Users can delete own module items"
  on public.aidyvlo_module_items for delete to authenticated
  using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.aidyvlo_module_items to authenticated;
