-- Passkey challenges that were already used, so the same unlock answer can't be replayed
-- (synced phone passkeys report a signature counter of 0, so the counter can't catch it).
-- Only the server (service role) touches it. Apply once; safe to re-run.
create table if not exists passkey_challenges (
  challenge_hash text primary key,
  user_id        uuid not null references profiles(id) on delete cascade,
  expires_at     timestamptz not null,
  created_at     timestamptz not null default now()
);
create index if not exists passkey_challenges_expires on passkey_challenges(expires_at);
alter table passkey_challenges enable row level security;
alter table passkey_challenges owner to p_bcb1de3b_admin;
revoke all on passkey_challenges from p_bcb1de3b_anon, p_bcb1de3b_authenticated;
grant select, insert, delete on passkey_challenges to p_bcb1de3b_service_role;
