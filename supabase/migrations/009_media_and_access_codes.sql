-- Credential media bucket + Paystack-sold verify access codes

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'credential-media',
  'credential-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "credential_media_public_read" on storage.objects;
create policy "credential_media_public_read"
  on storage.objects for select
  using (bucket_id = 'credential-media');

drop policy if exists "credential_media_auth_insert" on storage.objects;
create policy "credential_media_auth_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'credential-media');

drop policy if exists "credential_media_auth_update" on storage.objects;
create policy "credential_media_auth_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'credential-media')
  with check (bucket_id = 'credential-media');

drop policy if exists "credential_media_service" on storage.objects;
create policy "credential_media_service"
  on storage.objects for all
  to service_role
  using (bucket_id = 'credential-media')
  with check (bucket_id = 'credential-media');

create table if not exists public.verify_access_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  code_prefix text not null,
  label text,
  source text not null default 'manual'
    check (source in ('env', 'manual', 'paystack')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'REVOKED', 'EXPIRED')),
  buyer_email text,
  order_id uuid,
  max_uses int,
  use_count int not null default 0,
  expires_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.verify_access_orders (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  amount_ngn numeric not null,
  currency text not null default 'NGN',
  paystack_ref text not null unique,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),
  access_code_id uuid references public.verify_access_codes (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.verify_access_codes
  drop constraint if exists verify_access_codes_order_id_fkey;
alter table public.verify_access_codes
  add constraint verify_access_codes_order_id_fkey
  foreign key (order_id) references public.verify_access_orders (id) on delete set null;

create index if not exists verify_access_codes_hash_idx
  on public.verify_access_codes (code_hash);
create index if not exists verify_access_orders_ref_idx
  on public.verify_access_orders (paystack_ref);
create index if not exists verify_access_orders_email_idx
  on public.verify_access_orders (email);

alter table public.verify_access_codes enable row level security;
alter table public.verify_access_orders enable row level security;

drop policy if exists "verify_access_codes_admin" on public.verify_access_codes;
create policy "verify_access_codes_admin" on public.verify_access_codes
  for all using (public.current_role() = 'SUPER_ADMIN')
  with check (public.current_role() = 'SUPER_ADMIN');

drop policy if exists "verify_access_orders_admin" on public.verify_access_orders;
create policy "verify_access_orders_admin" on public.verify_access_orders
  for all using (public.current_role() = 'SUPER_ADMIN')
  with check (public.current_role() = 'SUPER_ADMIN');

grant select, insert, update, delete on public.verify_access_codes to service_role;
grant select, insert, update, delete on public.verify_access_orders to service_role;
