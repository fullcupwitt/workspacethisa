-- Run once in the SQL Editor of YOUR Supabase project.
begin;
create table if not exists public.workspace_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 1),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 16777216),
  updated_at timestamptz not null default now()
);
alter table public.workspace_snapshots enable row level security;
revoke all on public.workspace_snapshots from public, anon, authenticated;
grant select, insert, update on public.workspace_snapshots to authenticated;
drop policy if exists workspace_read_own on public.workspace_snapshots;
create policy workspace_read_own on public.workspace_snapshots for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists workspace_insert_own on public.workspace_snapshots;
create policy workspace_insert_own on public.workspace_snapshots for insert to authenticated with check ((select auth.uid()) = user_id and revision = 1);
drop policy if exists workspace_update_own on public.workspace_snapshots;
create policy workspace_update_own on public.workspace_snapshots for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Require each update to advance by exactly one revision.
create or replace function public.workspace_revision_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.revision <> old.revision + 1 then
    raise exception 'Invalid workspace revision' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists workspace_revision_guard on public.workspace_snapshots;
create trigger workspace_revision_guard before update on public.workspace_snapshots for each row execute function public.workspace_revision_guard();
commit;
