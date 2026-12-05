-- Shamir ceremonies, OAuth M2M clients, bank payouts

create table if not exists public.key_ceremonies (
  id uuid primary key default gen_random_uuid(),
  signing_key_id text not null,
  threshold int not null check (threshold >= 2),
  total_shares int not null check (total_shares >= threshold),
  status text not null default 'DISTRIBUTED'
    check (status in ('DISTRIBUTED', 'UNLOCKED', 'LOCKED', 'RETIRED')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  unlocked_at timestamptz,
  unlock_expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- Fingerprints only — share material never persisted server-side
create table if not exists public.key_shard_receipts (
  id uuid primary key default gen_random_uuid(),
  ceremony_id uuid not null references public.key_ceremonies (id) on delete cascade,
  share_index int not null,
  share_fingerprint text not null,
  custodian_label text,
  created_at timestamptz not null default now(),
  unique (ceremony_id, share_index)
);

create table if not exists public.oauth_clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  client_id text not null unique,
  client_secret_hash text not null,
  scopes text[] not null default array['credential:issue', 'credential:verify'],
  mtls_fingerprint text,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists oauth_clients_tenant_idx on public.oauth_clients (tenant_id);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.settlements (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  provider text not null default 'paystack'
    check (provider in ('paystack', 'manual', 'nip_gateway')),
  amount_ngn numeric not null,
  currency text not null default 'NGN',
  bank_code text,
  account_number text,
  account_name text,
  provider_ref text,
  transfer_code text,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'QUEUED', 'SUCCESS', 'FAILED', 'REVERSED')),
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payouts_settlement_idx on public.payouts (settlement_id);

alter table public.key_ceremonies enable row level security;
alter table public.key_shard_receipts enable row level security;
alter table public.oauth_clients enable row level security;
alter table public.payouts enable row level security;

drop policy if exists "key_ceremonies_admin" on public.key_ceremonies;
create policy "key_ceremonies_admin" on public.key_ceremonies
  for all using (public.current_role() = 'SUPER_ADMIN')
  with check (public.current_role() = 'SUPER_ADMIN');

drop policy if exists "key_shard_receipts_admin" on public.key_shard_receipts;
create policy "key_shard_receipts_admin" on public.key_shard_receipts
  for all using (public.current_role() = 'SUPER_ADMIN')
  with check (public.current_role() = 'SUPER_ADMIN');

drop policy if exists "oauth_clients_tenant" on public.oauth_clients;
create policy "oauth_clients_tenant" on public.oauth_clients
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.tenant_id = oauth_clients.tenant_id
    )
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.tenant_id = oauth_clients.tenant_id
        and p.role in ('PARTNER', 'INSTITUTION', 'SUPER_ADMIN')
    )
  );

drop policy if exists "payouts_tenant" on public.payouts;
create policy "payouts_tenant" on public.payouts
  for all using (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.tenant_id = payouts.tenant_id
    )
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.tenant_id = payouts.tenant_id
    )
  );

grant select, insert, update, delete on public.key_ceremonies to service_role;
grant select, insert, update, delete on public.key_shard_receipts to service_role;
grant select, insert, update, delete on public.oauth_clients to service_role;
grant select, insert, update, delete on public.payouts to service_role;
