-- Personal launch checklists for your own products (Omnia, PiBase...). One list per app,
-- stored in the studio settings row. Apply once; safe to re-run. Additive: the running
-- app ignores the column.
alter table studio_settings add column if not exists checklists jsonb not null default '[]'::jsonb;
