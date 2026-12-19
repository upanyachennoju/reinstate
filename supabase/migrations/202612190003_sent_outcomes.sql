-- Apply after 202612190002_case_work.sql.
-- Demo outcomes refer to synthetic notice IDs, which have no cases row.
alter table public.outcomes alter column case_id drop not null;
alter table public.outcomes add column if not exists case_ref text;
alter table public.outcomes add column if not exists attempt integer not null default 1;
update public.outcomes set case_ref = case_id::text where case_ref is null and case_id is not null;
