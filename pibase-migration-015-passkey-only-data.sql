-- Studio data only for passkey-confirmed sessions (PiBase 'aal2').
-- Before this, the password alone was enough to read clients, invoices and so on through the
-- PiBase API; after it, a session must also have used the passkey. Apply by hand, only after the
-- owner has a PiBase passkey (Settings -> Passkey). Works in any PiBase project. Undo: 015-down.
begin;
create or replace function public.passkey_session() returns boolean language sql stable
  as $$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;
grant execute on function public.passkey_session() to anon, authenticated, service_role;
alter policy booking_slot_claims_own on booking_slot_claims using (auth.uid() = user_id and public.passkey_session());
alter policy bookings_own on bookings using (auth.uid() = user_id and public.passkey_session());
alter policy client_files_own on client_files using (auth.uid() = user_id and public.passkey_session());
alter policy contacts_own on contacts using (auth.uid() = user_id and public.passkey_session()) with check (auth.uid() = user_id and public.passkey_session());
alter policy scheduled_sends_own on scheduled_sends using (auth.uid() = user_id and public.passkey_session());
alter policy clients_own on clients using (auth.uid() = user_id and public.passkey_session());
alter policy contracts_own on contracts using (auth.uid() = user_id and public.passkey_session());
alter policy discount_codes_own on discount_codes using (auth.uid() = user_id and public.passkey_session());
alter policy expenses_own on expenses using (auth.uid() = user_id and public.passkey_session());
alter policy invoices_own on invoices using (auth.uid() = user_id and public.passkey_session());
alter policy leads_own on leads using (auth.uid() = user_id and public.passkey_session());
alter policy messages_own on messages using (auth.uid() = user_id and public.passkey_session());
alter policy profiles_own on profiles using (auth.uid() = id and public.passkey_session());
alter policy proposals_own on proposals using (auth.uid() = user_id and public.passkey_session());
alter policy questionnaires_own on questionnaires using (auth.uid() = user_id and public.passkey_session());
alter policy quotes_own on quotes using (auth.uid() = user_id and public.passkey_session());
alter policy session_catalog_own on session_catalog using (auth.uid() = user_id and public.passkey_session());
alter policy settings_own on studio_settings using (auth.uid() = user_id and public.passkey_session());
alter policy security_events_read_own on security_events using (auth.uid() = user_id and public.passkey_session());
create or replace view sign_in_history with (security_barrier) as
  select created_at, success, reason, client_ip from auth.sign_in_events where user_id = auth.uid() and public.passkey_session();
commit;
