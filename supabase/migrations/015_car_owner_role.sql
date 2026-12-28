-- Car-owner portal role. Safe to re-run.
do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'app_role'
      and e.enumlabel = 'CAR_OWNER'
  ) then
    alter type public.app_role add value 'CAR_OWNER';
  end if;
end $$;

alter table public.profiles
  drop constraint if exists profiles_role_check;

-- Unknown metadata roles must not abort Auth signup (was causing "invalid credentials" on login).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text;
  assigned public.app_role;
begin
  requested := upper(coalesce(new.raw_user_meta_data->>'role', 'STUDENT'));
  begin
    assigned := requested::public.app_role;
  exception
    when invalid_text_representation then
      assigned := 'STUDENT';
  end;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    assigned
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
