alter table public.auth_email_otps
  add column if not exists code_plain text;
