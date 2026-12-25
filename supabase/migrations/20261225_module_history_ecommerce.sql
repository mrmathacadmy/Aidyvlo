-- Aidyvlo persistent module history + E-commerce catalog
-- Run once in Supabase SQL Editor for project ffmkdvmoyaostffoqkop.

create extension if not exists pgcrypto;

create table if not exists public.aidyvlo_module_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id text not null,
  module_name text not null,
  action text not null,
  prompt text,
  result jsonb not null default '{}'::jsonb,
  status text not null default 'completed' check (status in ('completed','failed','created','updated','deleted')),
  created_at timestamptz not null default now()
);

create index if not exists aidyvlo_module_history_user_module_created_idx
  on public.aidyvlo_module_history(user_id, module_id, created_at desc);

alter table public.aidyvlo_module_history enable row level security;
drop policy if exists "Users can read own module history" on public.aidyvlo_module_history;
create policy "Users can read own module history"
  on public.aidyvlo_module_history for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can add own module history" on public.aidyvlo_module_history;
create policy "Users can add own module history"
  on public.aidyvlo_module_history for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can delete own module history" on public.aidyvlo_module_history;
create policy "Users can delete own module history"
  on public.aidyvlo_module_history for delete to authenticated
  using (auth.uid() = user_id);

create table if not exists public.aidyvlo_commerce_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sku text,
  description text not null default '',
  category text not null default '',
  price numeric(12,2) not null default 0 check (price >= 0),
  currency text not null default 'INR',
  stock integer not null default 0 check (stock >= 0),
  image_path text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists aidyvlo_commerce_products_user_created_idx
  on public.aidyvlo_commerce_products(user_id, created_at desc);
create unique index if not exists aidyvlo_commerce_products_user_sku_unique
  on public.aidyvlo_commerce_products(user_id, sku)
  where sku is not null and sku <> '';

alter table public.aidyvlo_commerce_products enable row level security;
drop policy if exists "Users can read own products" on public.aidyvlo_commerce_products;
create policy "Users can read own products"
  on public.aidyvlo_commerce_products for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can add own products" on public.aidyvlo_commerce_products;
create policy "Users can add own products"
  on public.aidyvlo_commerce_products for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can update own products" on public.aidyvlo_commerce_products;
create policy "Users can update own products"
  on public.aidyvlo_commerce_products for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists "Users can delete own products" on public.aidyvlo_commerce_products;
create policy "Users can delete own products"
  on public.aidyvlo_commerce_products for delete to authenticated
  using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('aidyvlo-products', 'aidyvlo-products', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload own product images" on storage.objects;
create policy "Users can upload own product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'aidyvlo-products'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own product images" on storage.objects;
create policy "Users can update own product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'aidyvlo-products'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'aidyvlo-products'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own product images" on storage.objects;
create policy "Users can delete own product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'aidyvlo-products'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
