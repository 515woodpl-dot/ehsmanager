-- Security log: who revealed a saved password, opened or deleted a client file, used or
-- changed a passkey. Append-only: the server can add rows but nobody can change or delete
-- them through the API. Plus a view of this account's own sign-ins from PiBase.
-- Apply once; safe to re-run.
create table if not exists security_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  action      text not null,
  detail      jsonb not null default '{}'::jsonb,
  ip          text,
  user_agent  text
);
create index if not exists security_events_user_time on security_events(user_id, created_at desc);
alter table security_events enable row level security;
drop policy if exists security_events_read_own on security_events;
create policy security_events_read_own on security_events for select using (auth.uid() = user_id);
alter table security_events owner to p_bcb1de3b_admin;
revoke all on security_events from p_bcb1de3b_anon, p_bcb1de3b_authenticated, p_bcb1de3b_service_role;
grant select on security_events to p_bcb1de3b_authenticated;
grant select, insert on security_events to p_bcb1de3b_service_role;

-- This account's sign-ins (successful and failed) recorded by PiBase.
create or replace view sign_in_history with (security_barrier) as
  select created_at, success, reason, client_ip from auth.sign_in_events where user_id = auth.uid();
alter view sign_in_history owner to p_bcb1de3b_admin;
revoke all on sign_in_history from p_bcb1de3b_anon;
grant select on sign_in_history to p_bcb1de3b_authenticated;

-- The 515-only passkey tables were replaced by PiBase passkeys (v2.11.0).
drop table if exists passkey_challenges;
drop table if exists passkeys;
