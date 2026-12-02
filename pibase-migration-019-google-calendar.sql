-- Google Calendar: which Google event belongs to which meeting (booking), so the sync job
-- can update or remove it when the meeting changes, is cancelled or is deleted.
-- Written only by the server (service role). Works in any PiBase project. Safe to re-run.
begin;
create table if not exists public.google_event_links (
  booking_id  uuid primary key,          -- no foreign key: the link must outlive a deleted booking
  user_id     uuid not null references profiles(id) on delete cascade,
  calendar_id text not null default 'primary',
  event_id    text not null,
  hash        text not null default '',  -- what was last sent, to skip unchanged meetings
  updated_at  timestamptz not null default now()
);
create index if not exists google_event_links_user on public.google_event_links (user_id);
alter table public.google_event_links enable row level security;
drop policy if exists google_event_links_own on public.google_event_links;
create policy google_event_links_own on public.google_event_links for select using (auth.uid() = user_id);
grant select on public.google_event_links to authenticated;
grant select, insert, update, delete on public.google_event_links to service_role;
commit;
