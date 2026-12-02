-- Extra email addresses for a project ("Also email"), copied (CC) on every client email.
-- Comma separated. Safe to re-run.
alter table public.clients add column if not exists cc_emails text not null default '';
