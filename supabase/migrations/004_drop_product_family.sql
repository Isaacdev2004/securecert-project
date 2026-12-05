-- Step 5: education + government only — drop PRODUCT from credentials.family

-- Remap any legacy PRODUCT rows before tightening the check
update public.credentials
set family = 'EDUCATION'
where family = 'PRODUCT';

alter table public.credentials drop constraint if exists credentials_family_check;

alter table public.credentials
  add constraint credentials_family_check
  check (family is null or family in ('EDUCATION', 'GOVERNMENT'));
