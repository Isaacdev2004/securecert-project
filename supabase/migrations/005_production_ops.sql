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
