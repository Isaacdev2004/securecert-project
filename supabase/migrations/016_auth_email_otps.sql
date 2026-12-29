create table if not exists public.auth_email_otps (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0
);

alter table public.auth_email_otps enable row level security;
