-- Project checklist (domain, hosting, email, template, launch...) stored on the client.
-- Apply once to the existing PIBASE project; safe to re-run. Additive: the app that is
-- already running ignores the column. Table grants already cover new columns.
alter table clients add column if not exists checklist jsonb;
