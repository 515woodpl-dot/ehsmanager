-- What a saved client file was bought for (Domain, Hosting, Business email...). Apply once; safe to re-run.
-- Additive: the running app ignores it and new rows default to 'Other'.
alter table client_files add column if not exists category text not null default 'Other';
