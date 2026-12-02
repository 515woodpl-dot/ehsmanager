-- Undo 015: the password alone opens the studio data again.
begin;
alter policy booking_slot_claims_own on booking_slot_claims using (auth.uid() = user_id);
alter policy bookings_own on bookings using (auth.uid() = user_id);
alter policy client_files_own on client_files using (auth.uid() = user_id);
alter policy contacts_own on contacts using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter policy scheduled_sends_own on scheduled_sends using (auth.uid() = user_id);
alter policy clients_own on clients using (auth.uid() = user_id);
alter policy contracts_own on contracts using (auth.uid() = user_id);
alter policy discount_codes_own on discount_codes using (auth.uid() = user_id);
alter policy expenses_own on expenses using (auth.uid() = user_id);
alter policy invoices_own on invoices using (auth.uid() = user_id);
alter policy leads_own on leads using (auth.uid() = user_id);
alter policy messages_own on messages using (auth.uid() = user_id);
alter policy profiles_own on profiles using (auth.uid() = id);
alter policy proposals_own on proposals using (auth.uid() = user_id);
alter policy questionnaires_own on questionnaires using (auth.uid() = user_id);
alter policy quotes_own on quotes using (auth.uid() = user_id);
alter policy session_catalog_own on session_catalog using (auth.uid() = user_id);
alter policy settings_own on studio_settings using (auth.uid() = user_id);
alter policy security_events_read_own on security_events using (auth.uid() = user_id);
create or replace view sign_in_history with (security_barrier) as
  select created_at, success, reason, client_ip from auth.sign_in_events where user_id = auth.uid();
drop function if exists public.passkey_session();
commit;
