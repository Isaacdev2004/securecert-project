-- ============================================================
-- ONE-SHOT: fix service_role grants + ops tables + seed tenants/profiles
-- Paste into Supabase Dashboard → SQL Editor → Run
-- Project: swvdgkvhrieztvfgkbsk
-- ============================================================

-- 1) Restore default Supabase table privileges (tables exist but grants were missing)
grant usage on schema public to postgres, anon, authenticated, service_role;

grant all on all tables in schema public to postgres, service_role;
grant all on all sequences in schema public to postgres, service_role;
grant all on all routines in schema public to postgres, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public
  grant all on tables to postgres, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- 2) Production ops tables (from 005)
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

-- Re-apply grants for new tables
grant all on all tables in schema public to postgres, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- 3) Seed tenants
insert into public.tenants (id, name, slug, kind, status)
values
  ('11111111-1111-1111-1111-111111111111', 'University of Lagos', 'unilag', 'INSTITUTION', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', 'EduSoft Channel Partners', 'edusoft', 'PARTNER', 'ACTIVE'),
  ('33333333-3333-3333-3333-333333333333', 'LegitScan Platform', 'legitscan', 'PLATFORM', 'ACTIVE')
on conflict (id) do update set
  name = excluded.name,
  slug = excluded.slug,
  kind = excluded.kind,
  status = excluded.status;

-- 4) Profiles for the 5 auth users already created by setup:prod
insert into public.profiles (id, email, full_name, role, tenant_id)
values
  ('170369f6-8488-44ec-8ff9-6b0aafb49dad', 'registrar@unilag.edu.ng', 'Dr. A. Adeleke', 'INSTITUTION', '11111111-1111-1111-1111-111111111111'),
  ('f05c1b52-ca6a-4cca-8f30-7c25434da9c6', 'ops@edusoft.ng', 'Tunde Partner', 'PARTNER', '22222222-2222-2222-2222-222222222222'),
  ('1573ea9d-c72b-4fb3-8a73-5d86b2855d72', 'consular@wes.org', 'Embassy Desk Officer', 'VERIFIER', null),
  ('ad5c62c5-8365-4233-a3dc-28d826122bac', 'babatunde@student.unilag.edu.ng', 'Babatunde Adeleke Emmanuel', 'STUDENT', '11111111-1111-1111-1111-111111111111'),
  ('f178cc4f-9c68-4dbd-9d29-a3fd2ae28649', 'root@legitscan.ng', 'Platform Operator', 'SUPER_ADMIN', '33333333-3333-3333-3333-333333333333')
on conflict (id) do update set
  email = excluded.email,
  full_name = excluded.full_name,
  role = excluded.role,
  tenant_id = excluded.tenant_id;
