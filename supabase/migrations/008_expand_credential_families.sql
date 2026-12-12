-- Expand credentials.family for ID cards, wedding registry, and manufacturing products.
update public.credentials
set family = 'EDUCATION'
where family is not null
  and family not in ('EDUCATION', 'GOVERNMENT', 'ID_CARD', 'WEDDING', 'PRODUCT');

alter table public.credentials drop constraint if exists credentials_family_check;

alter table public.credentials
  add constraint credentials_family_check
  check (
    family is null
    or family in ('EDUCATION', 'GOVERNMENT', 'ID_CARD', 'WEDDING', 'PRODUCT')
  );
