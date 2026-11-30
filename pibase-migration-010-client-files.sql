-- PDFs and photos saved on a client (purchase invoices, receipts...). The files live on the
-- server's disk (FILES_DIR, outside the code folder); this table is the index.
-- Apply once; safe to re-run. Additive: the running app ignores it.
create table if not exists client_files (
  id          uuid primary key,
  user_id     uuid not null references profiles(id) on delete cascade,
  client_id   uuid not null references clients(id) on delete cascade,
  name        text not null,
  kind        text not null default 'Other',
  mime        text not null,
  ext         text not null,
  size        integer not null default 0,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists client_files_client on client_files(client_id, created_at desc);
alter table client_files enable row level security;
drop policy if exists client_files_own on client_files;
create policy client_files_own on client_files for all using (auth.uid() = user_id);
alter table client_files owner to p_bcb1de3b_admin;
grant select, insert, update, delete on client_files to p_bcb1de3b_anon, p_bcb1de3b_authenticated, p_bcb1de3b_service_role;
