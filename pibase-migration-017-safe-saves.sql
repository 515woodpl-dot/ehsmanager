-- Safe saves, faster refresh, booking window enforced in the database.
-- Works in any PiBase project (uses the shared anon / authenticated / service_role roles)
-- and skips tables a project does not have. Apply once; safe to re-run.
--
-- 1. rev: a revision number on records that the server also changes (payments, signatures,
--    client replies, proposal acceptance). Every update bumps it, so a writer can say
--    "update only if nobody changed it since I read it" (.eq('rev', n)) and retry otherwise.
-- 2. data_versions: one tiny row per studio, touched by every change. The app polls it and
--    reloads everything only when it moved (instead of reloading all data every 10 s).
-- 3. Indexes for the per-studio list queries.
-- 4. create_public_booking re-checks the booking window (open hours, blocked dates/times,
--    notice, horizon, past times) inside the transaction, with the settings row locked.
begin;

-- 1. Revision numbers ------------------------------------------------------------------
create or replace function public.bump_rev() returns trigger language plpgsql as $$
begin
  new.rev := coalesce(old.rev, 0) + 1;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['invoices', 'contracts', 'proposals', 'messages'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists rev bigint not null default 0', t);
      execute format('drop trigger if exists %I on public.%I', t || '_bump_rev', t);
      execute format('create trigger %I before update on public.%I for each row execute function public.bump_rev()', t || '_bump_rev', t);
    end if;
  end loop;
end $$;

-- 2. Change counter ----------------------------------------------------------------------
create table if not exists public.data_versions (
  user_id    uuid primary key,
  version    bigint not null default 0,
  changed_at timestamptz not null default now()
);
alter table public.data_versions enable row level security;
drop policy if exists data_versions_own on public.data_versions;
create policy data_versions_own on public.data_versions for select using (auth.uid() = user_id);
grant select on public.data_versions to authenticated, service_role;

create or replace function public.touch_data_version() returns trigger
  language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  uid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  if uid is not null then
    insert into public.data_versions as d (user_id, version, changed_at) values (uid, 1, now())
      on conflict (user_id) do update set version = d.version + 1, changed_at = now();
  end if;
  return null;
end $$;
revoke all on function public.touch_data_version() from public;

do $$
declare t text;
begin
  foreach t in array array['clients', 'invoices', 'bookings', 'contracts', 'quotes', 'questionnaires', 'messages',
                           'leads', 'session_catalog', 'discount_codes', 'proposals', 'expenses', 'studio_settings'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_touch_version', t);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.touch_data_version()', t || '_touch_version', t);
    end if;
  end loop;
end $$;

-- 3. Indexes ---------------------------------------------------------------------------
do $$
declare spec text[];
begin
  foreach spec slice 1 in array array[
    array['clients', 'user_id, created_at desc'], array['invoices', 'user_id, created_at desc'],
    array['bookings', 'user_id, date'], array['contracts', 'user_id, created_at desc'],
    array['quotes', 'user_id, created_at desc'], array['questionnaires', 'user_id, created_at desc'],
    array['messages', 'user_id, updated_at desc'], array['leads', 'user_id, created_at desc'],
    array['discount_codes', 'user_id, created_at desc']] loop
    if to_regclass('public.' || spec[1]) is not null then
      execute format('create index if not exists %I on public.%I (%s)', spec[1] || '_user_list', spec[1], spec[2]);
    end if;
  end loop;
  if to_regclass('public.messages') is not null then
    execute 'create index if not exists messages_user_client on public.messages (user_id, client_id, updated_at desc)';
  end if;
end $$;

-- 4. Booking window, checked inside the booking transaction ---------------------------------
-- Same rules as availableSlots() in lib/booking.js.
create or replace function public.booking_window_ok(p_user_id uuid, p_date date, p_time text, p_duration integer)
  returns boolean language plpgsql as $$
declare
  a jsonb; tz text; today date; notice integer; horizon integer; buffer integer;
  ranges jsonb; r jsonb; b jsonb; t integer; s integer; e integer; now_min integer; fits boolean := false;
  hm constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  -- Locked so a settings change waits for this booking (and the other way round).
  select coalesce(availability, '{}'::jsonb) into a from studio_settings where user_id = p_user_id for share;
  a := coalesce(a, '{}'::jsonb);
  tz := coalesce(nullif(a->>'timezone', ''), 'America/New_York');
  begin
    today := (now() at time zone tz)::date;
    now_min := extract(hour from now() at time zone tz)::integer * 60 + extract(minute from now() at time zone tz)::integer;
  exception when others then
    today := (now() at time zone 'UTC')::date;
    now_min := extract(hour from now() at time zone 'UTC')::integer * 60 + extract(minute from now() at time zone 'UTC')::integer;
  end;
  notice  := case when a ? 'noticeDays' then case when a->>'noticeDays' ~ '^[0-9]+$' then (a->>'noticeDays')::integer else 0 end else 1 end;
  horizon := least(365, case when a->>'horizonDays' ~ '^[0-9]+$' and (a->>'horizonDays')::integer > 0 then (a->>'horizonDays')::integer else 90 end);
  buffer  := greatest(0, least(120, case when a->>'bufferMinutes' ~ '^[0-9]+$' then (a->>'bufferMinutes')::integer else 0 end));
  if p_date - today < notice or p_date - today > horizon then return false; end if;

  for b in select * from jsonb_array_elements(case when jsonb_typeof(a->'blockedDates') = 'array' then a->'blockedDates' else '[]'::jsonb end) loop
    if (jsonb_typeof(b) = 'string' and b #>> '{}' = p_date::text) or (jsonb_typeof(b) = 'object' and b->>'date' = p_date::text) then return false; end if;
  end loop;

  if p_time !~ hm then return false; end if;
  t := split_part(p_time, ':', 1)::integer * 60 + split_part(p_time, ':', 2)::integer;
  if p_date = today and t <= now_min then return false; end if;

  ranges := a->'weekdays'->(extract(dow from p_date)::integer::text);
  if ranges is null then -- not set: the default week (Mon–Fri 09:00–17:00)
    ranges := case when extract(dow from p_date) between 1 and 5 then '[{"start":"09:00","end":"17:00"}]'::jsonb else '[]'::jsonb end;
  end if;
  for r in select * from jsonb_array_elements(case when jsonb_typeof(ranges) = 'array' then ranges else '[]'::jsonb end) loop
    if coalesce(r->>'start', '') ~ hm and coalesce(r->>'end', '') ~ hm then
      s := split_part(r->>'start', ':', 1)::integer * 60 + split_part(r->>'start', ':', 2)::integer;
      e := split_part(r->>'end', ':', 1)::integer * 60 + split_part(r->>'end', ':', 2)::integer;
      if t >= s and (t - s) % 30 = 0 and t + p_duration <= e then fits := true; end if;
    end if;
  end loop;
  if not fits then return false; end if;

  for b in select * from jsonb_array_elements(case when jsonb_typeof(a->'blockedTimes') = 'array' then a->'blockedTimes' else '[]'::jsonb end) loop
    if b->>'date' = p_date::text and coalesce(b->>'start', '') ~ hm and coalesce(b->>'end', '') ~ hm then
      s := split_part(b->>'start', ':', 1)::integer * 60 + split_part(b->>'start', ':', 2)::integer;
      e := split_part(b->>'end', ':', 1)::integer * 60 + split_part(b->>'end', ':', 2)::integer;
      if t < e and t + p_duration + buffer > s then return false; end if;
    end if;
  end loop;
  return true;
end $$;
revoke all on function public.booking_window_ok(uuid, date, text, integer) from public;
grant execute on function public.booking_window_ok(uuid, date, text, integer) to service_role;

commit;
-- The booking function itself is replaced by pibase-migration-017b-booking-window.sql
-- (generated from the live definition so nothing else in it changes).
