-- 013 · Privacy lockdown
--
-- Problem: two policies let ANY visitor holding the public anon key read every
-- ISSUED credential row (including payload.recipientPasscodeHash) and every
-- recipient row (full name, email, matric number) directly from the Supabase
-- REST API — bypassing the verify page's masking and passcode.
--
-- The app does not need them: the public verify route reads through the
-- server-side service-role client (src/lib/ledger → lookupLedger), which is
-- unaffected by RLS. After this migration only the owning tenant's signed-in
-- staff, verifiers and super-admins can read these tables through the API.
--
-- REVIEW BEFORE APPLYING. Test /verify on a staging project first.

drop policy if exists "credentials_public_issued_read" on public.credentials;
create policy "credentials_tenant_or_staff_read" on public.credentials
  for select using (
    tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or public.current_role() in ('SUPER_ADMIN', 'VERIFIER')
  );

drop policy if exists "recipients_public_issued_read" on public.recipients;
create policy "recipients_tenant_or_admin_read" on public.recipients
  for select using (
    tenant_id in (select tenant_id from public.profiles where id = auth.uid())
    or public.current_role() = 'SUPER_ADMIN'
  );

-- Defence in depth: anon should never need direct table access to PII.
revoke select on public.recipients from anon;
revoke select on public.credentials from anon;
