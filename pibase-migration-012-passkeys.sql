-- Passkeys that unlock saved passwords and client files (WebAuthn). One row per device.
-- Apply once; safe to re-run. Additive: the running app ignores it.
create table if not exists passkeys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles(id) on delete cascade,
  credential_id text not null unique,
  public_key    text not null,
  counter       bigint not null default 0,
  transports    jsonb not null default '[]'::jsonb,
  name          text not null default 'Passkey',
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists passkeys_user on passkeys(user_id);
alter table passkeys enable row level security;
drop policy if exists passkeys_own on passkeys;
-- The app's browser session may only read its own rows; everything else goes through the server.
create policy passkeys_own on passkeys for select using (auth.uid() = user_id);
alter table passkeys owner to p_bcb1de3b_admin;
grant select on passkeys to p_bcb1de3b_authenticated;
grant select, insert, update, delete on passkeys to p_bcb1de3b_service_role;
