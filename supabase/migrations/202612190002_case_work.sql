-- Apply after 202612190001_workspaces.sql.
-- Case references also cover the synthetic notice IDs in the Demo workspace.
create table if not exists public.case_facts (
  workspace_id text not null references public.workspaces(id),
  case_ref text not null,
  facts jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (workspace_id, case_ref)
);
create table if not exists public.letters (
  workspace_id text not null references public.workspaces(id),
  id uuid not null default gen_random_uuid(),
  case_ref text not null,
  attempt integer not null check (attempt > 0),
  body text not null,
  rejection_message text,
  created_at timestamptz not null default now(),
  primary key (workspace_id, id)
);
alter table public.outcomes add column if not exists sent_style text;
alter table public.outcomes add column if not exists filed_at timestamptz;
alter table public.outcomes add column if not exists decided_at timestamptz;
