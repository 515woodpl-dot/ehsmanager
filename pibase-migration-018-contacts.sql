-- Contacts: everyone the studio deals with (clients, leads, others), separate from projects.
-- Works in any PiBase project (shared roles). Apply once; safe to re-run.
-- Every project (clients row) with an email also keeps its person in contacts, whoever
-- creates it (the app, the contact form, a public booking): see sync_contact_from_client.
begin;

create table if not exists public.contacts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  first_name  text not null default '',
  last_name   text not null default '',
  company     text not null default '',
  email       text,
  email_key   text generated always as (nullif(lower(btrim(email)), '')) stored,
  phone       text not null default '',
  type        text not null default 'client' check (type in ('client', 'lead', 'other')),
  address1    text not null default '',
  address2    text not null default '',
  city        text not null default '',
  state       text not null default '',
  zip         text not null default '',
  country     text not null default '',
  notes       text not null default '',
  source      text not null default 'manual', -- manual | project | import
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists contacts_user_email on public.contacts (user_id, email_key);
create index if not exists contacts_user_list on public.contacts (user_id, created_at desc);
alter table public.contacts enable row level security;
drop policy if exists contacts_own on public.contacts;
create policy contacts_own on public.contacts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.contacts to authenticated, service_role;

-- The change counter (migration 017) moves when contacts change too.
do $$ begin
  if to_regproc('public.touch_data_version') is not null then
    drop trigger if exists contacts_touch_version on public.contacts;
    create trigger contacts_touch_version after insert or update or delete on public.contacts
      for each row execute function public.touch_data_version();
  end if;
end $$;

-- A project's person goes into contacts: added if new (lead while the project is an
-- inquiry, client after), and an existing lead becomes a client once the project moves on.
-- Never overwrites what is already filled in.
create or replace function public.sync_contact_from_client() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  full_name text := btrim(coalesce(new.name, ''));
  kind text := case when coalesce(new.status, 'inquiry') = 'inquiry' then 'lead' else 'client' end;
begin
  if nullif(lower(btrim(coalesce(new.email, ''))), '') is null then return new; end if;
  insert into public.contacts as c (user_id, first_name, last_name, email, phone, type, source, created_at)
  values (new.user_id, split_part(full_name, ' ', 1), btrim(substr(full_name, length(split_part(full_name, ' ', 1)) + 1)),
          btrim(new.email), coalesce(new.phone, ''), kind, 'project', coalesce(new.created_at, now()))
  on conflict (user_id, email_key) do update set
    phone = case when c.phone = '' then excluded.phone else c.phone end,
    first_name = case when c.first_name = '' and c.last_name = '' then excluded.first_name else c.first_name end,
    last_name = case when c.first_name = '' and c.last_name = '' then excluded.last_name else c.last_name end,
    type = case when c.type = 'lead' and excluded.type = 'client' then 'client' when c.type = 'other' then excluded.type else c.type end,
    updated_at = now();
  return new;
end $$;
revoke all on function public.sync_contact_from_client() from public;
drop trigger if exists clients_sync_contact on public.clients;
create trigger clients_sync_contact after insert or update of email, status on public.clients
  for each row execute function public.sync_contact_from_client();

-- Existing projects: their people, oldest first.
insert into public.contacts (user_id, first_name, last_name, email, phone, type, source, created_at)
select distinct on (user_id, lower(btrim(email)))
  user_id, split_part(btrim(name), ' ', 1), btrim(substr(btrim(name), length(split_part(btrim(name), ' ', 1)) + 1)),
  btrim(email), coalesce(phone, ''), case when coalesce(status, 'inquiry') = 'inquiry' then 'lead' else 'client' end, 'project', coalesce(created_at, now())
from public.clients
where nullif(lower(btrim(coalesce(email, ''))), '') is not null
order by user_id, lower(btrim(email)), created_at
on conflict (user_id, email_key) do nothing;

commit;
