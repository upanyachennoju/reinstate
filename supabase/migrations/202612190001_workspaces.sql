-- Run in the Supabase SQL editor. Create a private Storage bucket named
-- suspension-notices in the dashboard (or set SUPABASE_STORAGE_BUCKET).
create table if not exists public.workspaces (
  id text primary key check (id in ('demo', 'sandbox')),
  workspace_id text generated always as (id) stored unique
);
insert into public.workspaces (id) values ('demo'), ('sandbox') on conflict do nothing;

create table if not exists public.sellers (
  workspace_id text not null references public.workspaces(id),
  id text not null,
  slug text not null,
  name text not null,
  category text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, slug)
);
create table if not exists public.documents (
  workspace_id text not null references public.workspaces(id),
  seller_id text not null,
  name text not null,
  primary key (workspace_id, seller_id, name),
  foreign key (workspace_id, seller_id) references public.sellers(workspace_id, id) on delete cascade
);
create table if not exists public.cases (
  workspace_id text not null references public.workspaces(id),
  id uuid not null default gen_random_uuid(),
  seller_id text not null,
  notice_text text not null,
  asin text,
  product text,
  notice_date text,
  complaint_count integer,
  violation_type text not null check (violation_type in ('inauthentic', 'used_as_new', 'ip_complaint')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, id),
  foreign key (workspace_id, seller_id) references public.sellers(workspace_id, id)
);
create table if not exists public.uploads (
  workspace_id text not null references public.workspaces(id),
  id uuid not null default gen_random_uuid(),
  case_id uuid not null,
  object_path text not null,
  original_name text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, object_path),
  foreign key (workspace_id, case_id) references public.cases(workspace_id, id) on delete cascade
);
create table if not exists public.outcomes (
  workspace_id text not null references public.workspaces(id),
  id uuid not null default gen_random_uuid(),
  case_id uuid not null,
  result text not null check (result in ('reinstated', 'rejected')),
  reason text not null default '',
  poa jsonb not null,
  style text not null,
  attached_evidence text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (workspace_id, id),
  foreign key (workspace_id, case_id) references public.cases(workspace_id, id) on delete cascade
);
