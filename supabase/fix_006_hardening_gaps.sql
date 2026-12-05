-- Close production gaps: signing registry, partner schools, invites/IAM, settlement pay fields

-- Soft public-key registry (software today; HSM/KMS later via provider_ref)
create table if not exists public.signing_keys (
  id text primary key,
  alg text not null default 'Ed25519',
  public_key_pem text not null,
  source text not null check (source in ('env', 'file', 'ephemeral', 'hsm', 'kms')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'ROTATING', 'RETIRED')),
  provider_ref text,
  created_at timestamptz not null default now(),
  retired_at timestamptz
);

alter table public.signing_keys enable row level security;

drop policy if exists "signing_keys_read" on public.signing_keys;
create policy "signing_keys_read" on public.signing_keys
  for select using (auth.uid() is not null);

drop policy if exists "signing_keys_admin_write" on public.signing_keys;
create policy "signing_keys_admin_write" on public.signing_keys
  for all using (public.current_role() = 'SUPER_ADMIN')
  with check (public.current_role() = 'SUPER_ADMIN');

-- Partner channel ↔ school tenancies
create table if not exists public.partner_schools (
  id uuid primary key default gen_random_uuid(),
  partner_tenant_id uuid not null references public.tenants (id) on delete cascade,
  school_tenant_id uuid references public.tenants (id) on delete set null,
  display_name text not null,
  region text,
  sis_product text,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACTIVE', 'SANDBOX', 'SUSPENDED')),
  invited_email text,
  invited_at timestamptz default now(),
  activated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists partner_schools_partner_idx
  on public.partner_schools (partner_tenant_id);

alter table public.partner_schools enable row level security;

drop policy if exists "partner_schools_access" on public.partner_schools;
create policy "partner_schools_access" on public.partner_schools
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.tenant_id = partner_schools.partner_tenant_id
    )
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.tenant_id = partner_schools.partner_tenant_id
        and p.role in ('PARTNER', 'SUPER_ADMIN')
    )
  );

create index if not exists api_keys_tenant_idx on public.api_keys (tenant_id);
create index if not exists api_keys_prefix_idx on public.api_keys (key_prefix);

-- Org memberships (multi-admin / team IAM inside a tenant)
create table if not exists public.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  org_role text not null check (org_role in ('OWNER', 'REGISTRAR', 'OPERATOR', 'AUDITOR', 'ADMIN')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'INVITED', 'REVOKED')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create index if not exists tenant_memberships_tenant_idx
  on public.tenant_memberships (tenant_id);

alter table public.tenant_memberships enable row level security;

drop policy if exists "tenant_memberships_access" on public.tenant_memberships;
create policy "tenant_memberships_access" on public.tenant_memberships
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.tenant_id = tenant_memberships.tenant_id
    )
  );

drop policy if exists "tenant_memberships_write" on public.tenant_memberships;
create policy "tenant_memberships_write" on public.tenant_memberships
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.tenant_memberships m
      where m.user_id = auth.uid()
        and m.tenant_id = tenant_memberships.tenant_id
        and m.org_role in ('OWNER', 'ADMIN')
        and m.status = 'ACTIVE'
    )
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.tenant_memberships m
      where m.user_id = auth.uid()
        and m.tenant_id = tenant_memberships.tenant_id
        and m.org_role in ('OWNER', 'ADMIN')
        and m.status = 'ACTIVE'
    )
  );

-- Invites (portal role + optional org role)
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  email text not null,
  app_role public.app_role not null,
  org_role text check (
    org_role is null
    or org_role in ('OWNER', 'REGISTRAR', 'OPERATOR', 'AUDITOR', 'ADMIN')
  ),
  token_hash text not null unique,
  invited_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists invites_email_idx on public.invites (lower(email));

alter table public.invites enable row level security;

drop policy if exists "invites_staff" on public.invites;
create policy "invites_staff" on public.invites
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or (
      tenant_id is not null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.tenant_id = invites.tenant_id
      )
    )
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or (
      tenant_id is not null
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.tenant_id = invites.tenant_id
          and p.role in ('INSTITUTION', 'PARTNER', 'SUPER_ADMIN')
      )
    )
  );

-- Settlement payment lifecycle (bank rails stay external)
alter table public.settlements
  add column if not exists paid_at timestamptz,
  add column if not exists payment_ref text;

-- Signup: only STUDENT/VERIFIER may self-assign; issuers/admins via invite
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  requested text := coalesce(new.raw_user_meta_data->>'role', 'STUDENT');
  assigned public.app_role := 'STUDENT';
begin
  if requested in ('STUDENT', 'VERIFIER') then
    assigned := requested::public.app_role;
  end if;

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

grant select, insert, update, delete on public.signing_keys to service_role;
grant select, insert, update, delete on public.partner_schools to service_role;
grant select, insert, update, delete on public.tenant_memberships to service_role;
grant select, insert, update, delete on public.invites to service_role;
grant select, insert, update, delete on public.api_keys to service_role;
grant usage, select on all sequences in schema public to service_role;
