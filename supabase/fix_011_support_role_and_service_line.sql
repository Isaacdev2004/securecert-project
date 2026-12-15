-- Platform SUPPORT staff role + tenant service-line branding key (issuer category)

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in (
    'INSTITUTION',
    'PARTNER',
    'VERIFIER',
    'STUDENT',
    'SUPER_ADMIN',
    'SUPPORT'
  ));

-- Optional: document service line on tenant branding JSON
-- branding.issuerCategory ∈ EDUCATIONAL|GOVERNMENT|MEDICAL|BUSINESS|MANUFACTURING|HUB
comment on column public.tenants.branding is
  'JSON: domain, dnsVerified, verifyPublicFields, issuerCategory (service line)';
