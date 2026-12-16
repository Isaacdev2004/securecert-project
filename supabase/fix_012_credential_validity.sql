-- Credential QR validity period + renewal reminder tracking

alter table public.credentials
  add column if not exists expires_at timestamptz;

alter table public.credentials
  add column if not exists renewal_reminder_enabled boolean not null default false;

alter table public.credentials
  add column if not exists last_reminder_at timestamptz;

create index if not exists credentials_expires_at_idx
  on public.credentials (expires_at)
  where expires_at is not null;

create index if not exists credentials_renewal_reminder_idx
  on public.credentials (expires_at)
  where renewal_reminder_enabled = true and expires_at is not null;

comment on column public.credentials.expires_at is
  'Optional QR/credential validity end. NULL = no renewal term (never expires).';
comment on column public.credentials.renewal_reminder_enabled is
  'When true, cron emails renewal reminders to the holder before expires_at.';
