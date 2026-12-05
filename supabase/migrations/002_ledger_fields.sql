-- First-class authenticity fields for the shared ledger (optional; payload also stores these)

alter table public.credentials
  add column if not exists family text
    check (family is null or family in ('EDUCATION', 'GOVERNMENT', 'PRODUCT'));

alter table public.credentials
  add column if not exists education_level text
    check (
      education_level is null
      or education_level in ('PRIMARY', 'SECONDARY', 'UNIVERSITY', 'PROFESSIONAL')
    );

alter table public.credentials
  add column if not exists classification text;

create index if not exists credentials_family_idx on public.credentials (family);
create index if not exists credentials_education_level_idx
  on public.credentials (education_level);

-- Allow public read of recipient names for issued credentials (verify result UI)
drop policy if exists "recipients_public_issued_read" on public.recipients;
create policy "recipients_public_issued_read" on public.recipients
  for select using (
    exists (
      select 1 from public.credentials c
      where c.recipient_id = recipients.id and c.status = 'ISSUED'
    )
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or public.current_role() = 'SUPER_ADMIN'
  );
