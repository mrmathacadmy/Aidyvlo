-- Content Calendar management for saved Social Media Studio drafts.
-- Run once in Supabase SQL Editor for project ffmkdvmoyaostffoqkop.

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.aidyvlo_module_history to authenticated;

drop policy if exists "Users can update own module history" on public.aidyvlo_module_history;
create policy "Users can update own module history"
  on public.aidyvlo_module_history for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
