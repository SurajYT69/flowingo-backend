-- Module 1 (own metrics) + job runner state.
create table if not exists account_daily (
  workspace_id bigint not null references workspaces(id) on delete cascade,
  ig_user_id text not null,
  date date not null,                 -- IST day the numbers describe
  followers integer, follows integer, media_count integer,
  reach integer, views integer, accounts_engaged integer, total_interactions integer,
  likes integer, comments integer, shares integer, saves integer,
  profile_views integer, website_clicks integer, follower_change integer,
  raw jsonb,
  at timestamptz not null default now(),
  primary key (workspace_id, ig_user_id, date)
);
create table if not exists media_insights (
  workspace_id bigint not null references workspaces(id) on delete cascade,
  ig_user_id text not null,
  media_id text not null,
  posted_at timestamptz,
  media_type text, product_type text,
  caption text, permalink text, thumbnail text,
  views integer, reach integer, likes integer, comments integer, shares integer, saved integer,
  total_interactions integer, avg_watch_ms integer,
  raw jsonb,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, ig_user_id, media_id)
);
create index if not exists media_insights_time on media_insights(workspace_id, ig_user_id, posted_at desc);
create table if not exists audience_snapshots (
  workspace_id bigint not null references workspaces(id) on delete cascade,
  ig_user_id text not null,
  date date not null,
  data jsonb not null,
  primary key (workspace_id, ig_user_id, date)
);
create table if not exists job_runs (
  name text primary key,
  last_at timestamptz,
  last_ok boolean,
  last_note text
);
alter table account_daily enable row level security;
alter table media_insights enable row level security;
alter table audience_snapshots enable row level security;
alter table job_runs enable row level security;
