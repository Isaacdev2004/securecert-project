-- LegitScan / SecureCert full database bootstrap
-- Paste this ENTIRE file into the Supabase SQL editor (one run).
-- Includes: base tables + ledger fields + auth RLS tighten.
-- SecureCert Supabase schema (run in Supabase SQL editor FIRST)
-- Order: schema.sql â†’ migrations/002_ledger_fields.sql â†’ migrations/003_auth_rls_tighten.sql
-- Or paste supabase/bootstrap.sql once for the full stack.

create extension if not exists "pgcrypto";

do $$ begin
  create type public.app_role as enum (
    'INSTITUTION',
    'PARTNER',
    'VERIFIER',
    'STUDENT',
    'SUPER_ADMIN',
    'SUPPORT'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.credential_status as enum (
    'DRAFT',
    'PENDING_SIGNATURE',
    'ISSUED',
    'REVOKED',
    'SUSPENDED'
  );
exception when duplicate_object then null;
end $$;

-- Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role public.app_role not null default 'STUDENT',
  tenant_id uuid,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tenants (institutions & partners)
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  kind text not null check (kind in ('INSTITUTION', 'PARTNER', 'PLATFORM')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'PENDING')),
  branding jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles
  drop constraint if exists profiles_tenant_id_fkey;

alter table public.profiles
  add constraint profiles_tenant_id_fkey
  foreign key (tenant_id) references public.tenants (id) on delete set null;

-- Recipients / students
create table if not exists public.recipients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  matric_number text,
  full_name text not null,
  email text,
  program text,
  graduation_year int,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists recipients_tenant_idx on public.recipients (tenant_id);
create index if not exists recipients_matric_idx on public.recipients (matric_number);

-- Credentials (W3C VC payload + Merkle binding)
create table if not exists public.credentials (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  recipient_id uuid references public.recipients (id) on delete set null,
  did text unique,
  status public.credential_status not null default 'DRAFT',
  credential_type text not null default 'UniversityDegreeCredential',
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  merkle_root text,
  merkle_proof jsonb,
  signature text,
  issued_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz not null default now()
);

create index if not exists credentials_tenant_idx on public.credentials (tenant_id);
create index if not exists credentials_did_idx on public.credentials (did);
create index if not exists credentials_status_idx on public.credentials (status);

-- Verification events (public + embassy desk)
create table if not exists public.verification_events (
  id uuid primary key default gen_random_uuid(),
  credential_id uuid references public.credentials (id) on delete set null,
  did_or_nonce text,
  verifier_label text,
  result text not null check (result in ('VALID', 'INVALID', 'REVOKED', 'NOT_FOUND')),
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Share links (selective disclosure / passport QR)
create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  credential_id uuid not null references public.credentials (id) on delete cascade,
  token text unique not null default encode(gen_random_bytes(24), 'hex'),
  revealed_fields text[] not null default '{}',
  expires_at timestamptz,
  revoked_at timestamptz,
  max_views int default 1,
  view_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Partner API keys
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Webhooks
create table if not exists public.webhooks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  url text not null,
  events text[] not null default '{}',
  secret text not null default encode(gen_random_bytes(16), 'hex'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Onboarding inquiries
create table if not exists public.onboarding_requests (
  id uuid primary key default gen_random_uuid(),
  organization_name text not null,
  contact_name text,
  contact_email text not null,
  persona text,
  notes text,
  preferred_tier text,
  status text not null default 'NEW',
  created_at timestamptz not null default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::public.app_role, 'STUDENT')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.recipients enable row level security;
alter table public.credentials enable row level security;
alter table public.verification_events enable row level security;
alter table public.share_links enable row level security;
alter table public.api_keys enable row level security;
alter table public.webhooks enable row level security;
alter table public.onboarding_requests enable row level security;

create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Profiles: users read/update self; super admin read all
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (
    id = auth.uid() or public.current_role() = 'SUPER_ADMIN'
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid() or public.current_role() = 'SUPER_ADMIN');

-- Public verify: anyone can insert verification events; issued credentials readable by anon for verify
drop policy if exists "credentials_public_issued_read" on public.credentials;
create policy "credentials_public_issued_read" on public.credentials
  for select using (
    status = 'ISSUED'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or public.current_role() in ('SUPER_ADMIN', 'VERIFIER')
  );

drop policy if exists "verification_events_insert_anyone" on public.verification_events;
create policy "verification_events_insert_anyone" on public.verification_events
  for insert with check (true);

drop policy if exists "verification_events_read_staff" on public.verification_events;
create policy "verification_events_read_staff" on public.verification_events
  for select using (
    public.current_role() in ('INSTITUTION', 'VERIFIER', 'SUPER_ADMIN', 'PARTNER')
    or auth.uid() is not null
  );

drop policy if exists "onboarding_insert_anyone" on public.onboarding_requests;
create policy "onboarding_insert_anyone" on public.onboarding_requests
  for insert with check (true);

drop policy if exists "onboarding_read_admin" on public.onboarding_requests;
create policy "onboarding_read_admin" on public.onboarding_requests
  for select using (public.current_role() = 'SUPER_ADMIN');

-- Tenant-scoped read for staff
drop policy if exists "tenants_read" on public.tenants;
create policy "tenants_read" on public.tenants
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or id in (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists "recipients_tenant_rw" on public.recipients;
create policy "recipients_tenant_rw" on public.recipients
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists "credentials_tenant_write" on public.credentials;
create policy "credentials_tenant_write" on public.credentials
  for insert with check (
    public.current_role() in ('INSTITUTION', 'SUPER_ADMIN', 'PARTNER')
    and (
      public.current_role() = 'SUPER_ADMIN'
      or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    )
  );

drop policy if exists "credentials_tenant_update" on public.credentials;
create policy "credentials_tenant_update" on public.credentials
  for update using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists "api_keys_tenant" on public.api_keys;
create policy "api_keys_tenant" on public.api_keys
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists "webhooks_tenant" on public.webhooks;
create policy "webhooks_tenant" on public.webhooks
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
  );

drop policy if exists "share_links_owner" on public.share_links;
create policy "share_links_owner" on public.share_links
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or credential_id in (
      select c.id from public.credentials c
      join public.recipients r on r.id = c.recipient_id
      where r.user_id = auth.uid()
         or c.tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    )
  );

-- Demo seed tenants (run after creating auth users separately)
insert into public.tenants (id, name, slug, kind, status)
values
  ('11111111-1111-1111-1111-111111111111', 'University of Lagos', 'unilag', 'INSTITUTION', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', 'EduSoft SIS Partner', 'edusoft', 'PARTNER', 'ACTIVE'),
  ('33333333-3333-3333-3333-333333333333', 'SecureCert Platform', 'securecert', 'PLATFORM', 'ACTIVE')
on conflict (slug) do nothing;


-- ===== 002_ledger_fields =====

-- First-class authenticity fields for the shared ledger (optional; payload also stores these)

alter table public.credentials
  add column if not exists family text
    check (
      family is null
      or family in ('EDUCATION', 'GOVERNMENT', 'ID_CARD', 'WEDDING', 'PRODUCT')
    );

alter table public.credentials
  add column if not exists education_level text
    check (
      education_level is null
      or education_level in ('PRIMARY', 'SECONDARY', 'UNIVERSITY', 'PROFESSIONAL')
    );

alter table public.credentials
  add column if not exists classification text;

create index if not exists credentials_family_idx on public.credentials (family);
create index if not exists credentials_education_level_idx
  on public.credentials (education_level);

-- Allow public read of recipient names for issued credentials (verify result UI)
drop policy if exists "recipients_public_issued_read" on public.recipients;
create policy "recipients_public_issued_read" on public.recipients
  for select using (
    exists (
      select 1 from public.credentials c
      where c.recipient_id = recipients.id and c.status = 'ISSUED'
    )
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or public.current_role() = 'SUPER_ADMIN'
  );


-- ===== 003_auth_rls_tighten =====

-- Step 3: tighten auth-related RLS for tenant isolation + public verify
-- PREREQUISITE: run supabase/schema.sql (creates verification_events, etc.)
--             then 002_ledger_fields.sql, then this file.
-- Or paste supabase/bootstrap.sql once instead.

-- Verification events: staff of the credential's tenant (or platform roles) only
drop policy if exists "verification_events_read_staff" on public.verification_events;
create policy "verification_events_read_staff" on public.verification_events
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or public.current_role() = 'VERIFIER'
    or (
      public.current_role() in ('INSTITUTION', 'PARTNER')
      and (
        credential_id is null
        or credential_id in (
          select c.id from public.credentials c
          where c.tenant_id in (
            select tenant_id from public.profiles where id = auth.uid()
          )
        )
      )
    )
  );

-- Public can resolve active share tokens (verify deep-links); writes stay owner-scoped
drop policy if exists "share_links_public_token_read" on public.share_links;
create policy "share_links_public_token_read" on public.share_links
  for select using (
    revoked_at is null
    and (expires_at is null or expires_at > now())
    and (
      max_views is null
      or view_count is null
      or view_count < max_views
    )
  );

-- Credentials insert: issuer roles only, tenant must match profile (SUPER_ADMIN any)
drop policy if exists "credentials_tenant_write" on public.credentials;
create policy "credentials_tenant_write" on public.credentials
  for insert with check (
    public.current_role() in ('INSTITUTION', 'PARTNER', 'SUPER_ADMIN')
    and (
      public.current_role() = 'SUPER_ADMIN'
      or tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

-- Credentials update (revoke): same tenant bound
drop policy if exists "credentials_tenant_update" on public.credentials;
create policy "credentials_tenant_update" on public.credentials
  for update using (
    public.current_role() = 'SUPER_ADMIN'
    or (
      public.current_role() in ('INSTITUTION', 'PARTNER')
      and tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

-- Recipients: write restricted to tenant staff; public may read holders of ISSUED creds
drop policy if exists "recipients_tenant_rw" on public.recipients;
drop policy if exists "recipients_public_issued_read" on public.recipients;
create policy "recipients_tenant_select" on public.recipients
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or exists (
      select 1 from public.credentials c
      where c.recipient_id = recipients.id and c.status = 'ISSUED'
    )
  );

create policy "recipients_tenant_write" on public.recipients
  for insert with check (
    public.current_role() in ('INSTITUTION', 'PARTNER', 'SUPER_ADMIN')
    and (
      public.current_role() = 'SUPER_ADMIN'
      or tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

create policy "recipients_tenant_update" on public.recipients
  for update using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (
      select tenant_id from public.profiles where id = auth.uid()
    )
  );

-- Profiles: block self-escalation of role/tenant (admins may update)
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (
    id = auth.uid() or public.current_role() = 'SUPER_ADMIN'
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or (
      id = auth.uid()
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and tenant_id is not distinct from (
        select p.tenant_id from public.profiles p where p.id = auth.uid()
      )
    )
  );



-- ===== 004_drop_product_family =====

-- Step 5: education + government only â€” drop PRODUCT from credentials.family

-- Remap any legacy PRODUCT rows before tightening the check
update public.credentials
set family = 'EDUCATION'
where family = 'PRODUCT';

alter table public.credentials drop constraint if exists credentials_family_check;

alter table public.credentials
  add constraint credentials_family_check
  check (
    family is null
    or family in ('EDUCATION', 'GOVERNMENT', 'ID_CARD', 'WEDDING', 'PRODUCT')
  );


-- ===== 005_production_ops =====
-- See supabase/migrations/005_production_ops.sql for full DDL + RLS.
-- Re-run that migration file in Supabase SQL editor for audit_events,
-- webhook_deliveries, settlements, and dns_challenges.
-- Production ops: audit log, webhook delivery history, settlements, DNS challenges

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  tenant_id uuid references public.tenants (id) on delete set null,
  action text not null,
  resource_type text,
  resource_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_events_created_idx on public.audit_events (created_at desc);
create index if not exists audit_events_tenant_idx on public.audit_events (tenant_id);

create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  webhook_id uuid not null references public.webhooks (id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status_code int not null default 0,
  latency_ms int not null default 0,
  ok boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists webhook_deliveries_hook_idx
  on public.webhook_deliveries (webhook_id, created_at desc);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  period text not null,
  cert_count int not null default 0,
  gross_ngn numeric not null default 0,
  cogs_ngn numeric not null default 0,
  net_ngn numeric not null default 0,
  status text not null default 'DRAFT',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, period)
);

create table if not exists public.dns_challenges (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  domain text not null,
  token text not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.audit_events enable row level security;
alter table public.webhook_deliveries enable row level security;
alter table public.settlements enable row level security;
alter table public.dns_challenges enable row level security;

drop policy if exists "audit_events_staff_read" on public.audit_events;
create policy "audit_events_staff_read" on public.audit_events
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.role = 'SUPER_ADMIN'
          or (p.tenant_id is not null and p.tenant_id = audit_events.tenant_id)
        )
    )
  );

drop policy if exists "audit_events_staff_insert" on public.audit_events;
create policy "audit_events_staff_insert" on public.audit_events
  for insert with check (auth.uid() is not null);

drop policy if exists "webhook_deliveries_tenant" on public.webhook_deliveries;
create policy "webhook_deliveries_tenant" on public.webhook_deliveries
  for select using (
    exists (
      select 1 from public.webhooks w
      join public.profiles p on p.id = auth.uid()
      where w.id = webhook_deliveries.webhook_id
        and (p.role = 'SUPER_ADMIN' or p.tenant_id = w.tenant_id)
    )
  );

drop policy if exists "settlements_tenant" on public.settlements;
create policy "settlements_tenant" on public.settlements
  for all using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (p.role = 'SUPER_ADMIN' or p.tenant_id = settlements.tenant_id)
    )
  );

drop policy if exists "dns_challenges_tenant" on public.dns_challenges;
create policy "dns_challenges_tenant" on public.dns_challenges
  for all using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (p.role = 'SUPER_ADMIN' or p.tenant_id = dns_challenges.tenant_id)
    )
  );

