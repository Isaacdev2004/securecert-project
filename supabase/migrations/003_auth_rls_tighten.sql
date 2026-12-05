-- Step 3: tighten auth-related RLS for tenant isolation + public verify
-- PREREQUISITE: run supabase/schema.sql (creates verification_events, etc.)
--             then 002_ledger_fields.sql, then this file.
-- Or paste supabase/bootstrap.sql once instead.

-- Verification events: staff of the credential's tenant (or platform roles) only
drop policy if exists "verification_events_read_staff" on public.verification_events;
create policy "verification_events_read_staff" on public.verification_events
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or public.current_role() = 'VERIFIER'
    or (
      public.current_role() in ('INSTITUTION', 'PARTNER')
      and (
        credential_id is null
        or credential_id in (
          select c.id from public.credentials c
          where c.tenant_id in (
            select tenant_id from public.profiles where id = auth.uid()
          )
        )
      )
    )
  );

-- Public can resolve active share tokens (verify deep-links); writes stay owner-scoped
drop policy if exists "share_links_public_token_read" on public.share_links;
create policy "share_links_public_token_read" on public.share_links
  for select using (
    revoked_at is null
    and (expires_at is null or expires_at > now())
    and (
      max_views is null
      or view_count is null
      or view_count < max_views
    )
  );

-- Credentials insert: issuer roles only, tenant must match profile (SUPER_ADMIN any)
drop policy if exists "credentials_tenant_write" on public.credentials;
create policy "credentials_tenant_write" on public.credentials
  for insert with check (
    public.current_role() in ('INSTITUTION', 'PARTNER', 'SUPER_ADMIN')
    and (
      public.current_role() = 'SUPER_ADMIN'
      or tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

-- Credentials update (revoke): same tenant bound
drop policy if exists "credentials_tenant_update" on public.credentials;
create policy "credentials_tenant_update" on public.credentials
  for update using (
    public.current_role() = 'SUPER_ADMIN'
    or (
      public.current_role() in ('INSTITUTION', 'PARTNER')
      and tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

-- Recipients: write restricted to tenant staff; public may read holders of ISSUED creds
drop policy if exists "recipients_tenant_rw" on public.recipients;
drop policy if exists "recipients_public_issued_read" on public.recipients;
create policy "recipients_tenant_select" on public.recipients
  for select using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or exists (
      select 1 from public.credentials c
      where c.recipient_id = recipients.id and c.status = 'ISSUED'
    )
  );

create policy "recipients_tenant_write" on public.recipients
  for insert with check (
    public.current_role() in ('INSTITUTION', 'PARTNER', 'SUPER_ADMIN')
    and (
      public.current_role() = 'SUPER_ADMIN'
      or tenant_id in (
        select tenant_id from public.profiles where id = auth.uid()
      )
    )
  );

create policy "recipients_tenant_update" on public.recipients
  for update using (
    public.current_role() = 'SUPER_ADMIN'
    or tenant_id in (
      select tenant_id from public.profiles where id = auth.uid()
    )
  );

-- Profiles: block self-escalation of role/tenant (admins may update)
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (
    id = auth.uid() or public.current_role() = 'SUPER_ADMIN'
  )
  with check (
    public.current_role() = 'SUPER_ADMIN'
    or (
      id = auth.uid()
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and tenant_id is not distinct from (
        select p.tenant_id from public.profiles p where p.id = auth.uid()
      )
    )
  );
