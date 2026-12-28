-- Car-owner unique QR records (self-serve, keyed by VIN / chassis).
create table if not exists public.vehicle_qrs (
  id uuid primary key,
  did text not null unique,
  vin text not null,
  certificate_number text,
  poc_vid text,
  registration_number text,
  plate text,
  previous_number text,
  make text,
  model text,
  color text,
  state text,
  vehicle_type text,
  chassis_number text,
  engine_number text,
  registration_date text,
  expiry_date text,
  owner_name text not null,
  owner_address text,
  owner_email text not null,
  owner_user_id text,
  status text not null default 'PENDING_PAYMENT',
  paystack_ref text,
  paid_at timestamptz,
  amount_ngn integer not null default 5000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  transfers jsonb not null default '[]'::jsonb,
  constraint vehicle_qrs_status_check check (
    status in ('PENDING_PAYMENT', 'ACTIVE', 'STOLEN', 'REVOKED')
  )
);

create unique index if not exists vehicle_qrs_active_vin
  on public.vehicle_qrs (vin)
  where status <> 'REVOKED';

create index if not exists vehicle_qrs_owner_email on public.vehicle_qrs (owner_email);
create index if not exists vehicle_qrs_vin on public.vehicle_qrs (vin);

alter table public.vehicle_qrs enable row level security;
