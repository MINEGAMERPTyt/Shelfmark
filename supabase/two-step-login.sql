/*
  Shelfmark: two-step login in the database

  Run once in the Supabase SQL Editor.

  People who turned on two-step login must have entered their code before
  the database returns or changes anything. People without it are not
  affected. Existing rules stay in place: these are added on top of them.
*/

begin;

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.two_step_passed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or not exists (
      select 1
      from auth.mfa_factors
      where user_id = (select auth.uid())
        and status = 'verified'
    );
$$;

revoke all on function private.two_step_passed() from public;
grant execute on function private.two_step_passed() to authenticated;

/* Every Shelfmark table that already has Row Level Security. */
do $$
declare
  target record;
begin
  for target in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relrowsecurity
  loop
    execute format(
      'drop policy if exists "Two-step login" on public.%I',
      target.relname
    );
    execute format(
      'create policy "Two-step login" on public.%I as restrictive
         for all to authenticated
         using ((select private.two_step_passed()))
         with check ((select private.two_step_passed()))',
      target.relname
    );
  end loop;
end
$$;

/* Photographs. */
drop policy if exists "Shelfmark two-step login" on storage.objects;
create policy "Shelfmark two-step login" on storage.objects
  as restrictive
  for all to authenticated
  using (
    bucket_id <> 'item-images' or (select private.two_step_passed())
  )
  with check (
    bucket_id <> 'item-images' or (select private.two_step_passed())
  );

commit;

/* Tables listed here have no Row Level Security and need it. */
select c.relname as table_without_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and not c.relrowsecurity;
