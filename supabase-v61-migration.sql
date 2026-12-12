-- Run once in the SQL Editor of YOUR Supabase project.
begin;
create table if not exists public.workspace_sync_v61 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 1),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 16777216),
  updated_at timestamptz not null default now()
);
alter table public.workspace_sync_v61 enable row level security;
revoke all on public.workspace_sync_v61 from public, anon, authenticated;
grant select, insert, update on public.workspace_sync_v61 to authenticated;
drop policy if exists workspace_read_own on public.workspace_sync_v61;
create policy workspace_read_own on public.workspace_sync_v61 for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists workspace_insert_own on public.workspace_sync_v61;
create policy workspace_insert_own on public.workspace_sync_v61 for insert to authenticated with check ((select auth.uid()) = user_id and revision = 1);
drop policy if exists workspace_update_own on public.workspace_sync_v61;
create policy workspace_update_own on public.workspace_sync_v61 for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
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
drop trigger if exists workspace_revision_guard on public.workspace_sync_v61;
create trigger workspace_revision_guard before update on public.workspace_sync_v61 for each row execute function public.workspace_revision_guard();

-- Preserve V6.0 data, but stop old clients from writing after migration.
revoke insert, update, delete on public.workspace_snapshots from authenticated, anon, public;
-- Apply delta atomically under row lock + expected revision. SECURITY INVOKER uses existing RLS.
create or replace function public.workspace_apply_v61(p_revision bigint, p_ops jsonb)
returns setof public.workspace_sync_v61
language plpgsql security invoker set search_path = '' as $$
declare doc jsonb; op jsonb; path text[]; current_rev bigint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 100000 then raise exception 'Invalid delta'; end if;
  select revision, payload into current_rev, doc from public.workspace_sync_v61 where user_id=auth.uid() for update;
  if not found or current_rev <> p_revision then return; end if;
  for op in select value from jsonb_array_elements(p_ops) loop
    select array_agg(value order by ord) into path from jsonb_array_elements_text(op->'path') with ordinality as a(value,ord);
    if coalesce(array_length(path,1),0)=0 then raise exception 'Root replacement forbidden'; end if;
    if op->>'op'='remove' then doc := doc #- path;
    elsif op->>'op'='set' and op ? 'value' then doc := jsonb_set(doc,path,op->'value',true);
    else raise exception 'Invalid delta operation'; end if;
  end loop;
  return query update public.workspace_sync_v61 set revision=p_revision+1,payload=doc where user_id=auth.uid() returning *;
end;
$$;
revoke all on function public.workspace_apply_v61(bigint,jsonb) from public, anon;
grant execute on function public.workspace_apply_v61(bigint,jsonb) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication where pubname='supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='workspace_sync_v61') then
    alter publication supabase_realtime add table public.workspace_sync_v61;
  end if;
end $$;
commit;
