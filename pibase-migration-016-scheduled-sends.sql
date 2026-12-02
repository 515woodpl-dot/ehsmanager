-- Invoices scheduled to be emailed later ("Send later" in the invoice email window).
-- The server sends them on time (cron -> /api/cron/send-scheduled, service role).
-- Apply once; safe to re-run. Additive: the running app ignores it until used.
create table if not exists scheduled_sends (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  invoice_id  uuid not null references invoices(id) on delete cascade,
  client_id   uuid references clients(id) on delete cascade,
  send_at     timestamptz not null,
  subject     text,
  message     text,
  status      text not null default 'scheduled', -- scheduled | sending | sent | skipped | failed | cancelled
  result      text,
  sent_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists scheduled_sends_due on scheduled_sends(send_at) where status = 'scheduled';
create index if not exists scheduled_sends_invoice on scheduled_sends(invoice_id);
alter table scheduled_sends enable row level security;
drop policy if exists scheduled_sends_own on scheduled_sends;
create policy scheduled_sends_own on scheduled_sends for all using (auth.uid() = user_id);
alter table scheduled_sends owner to p_bcb1de3b_admin;
grant select, insert, update, delete on scheduled_sends to p_bcb1de3b_anon, p_bcb1de3b_authenticated, p_bcb1de3b_service_role;
