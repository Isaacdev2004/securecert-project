-- Platform SUPPORT staff role (Postgres enum app_role — not a CHECK constraint)

-- Add SUPPORT to the existing enum (idempotent-safe for re-runs)
do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'app_role'
      and e.enumlabel = 'SUPPORT'
  ) then
    alter type public.app_role add value 'SUPPORT';
  end if;
end $$;

-- Drop mistaken CHECK constraint from earlier failed attempt (if any)
alter table public.profiles
  drop constraint if exists profiles_role_check;

-- Document service line on tenant branding JSON
-- branding.issuerCategory ∈ EDUCATIONAL|GOVERNMENT|MEDICAL|BUSINESS|MANUFACTURING|HUB
comment on column public.tenants.branding is
  'JSON: domain, dnsVerified, verifyPublicFields, issuerCategory (service line)';
