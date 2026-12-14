-- Optional tenant scoping for issuer-minted access codes
alter table public.verify_access_codes
  add column if not exists tenant_id uuid references public.tenants(id) on delete set null;

create index if not exists verify_access_codes_tenant_idx
  on public.verify_access_codes (tenant_id);
