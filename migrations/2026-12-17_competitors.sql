-- Module 2: competitors. Tracking list is per workspace; public snapshots are shared by handle (one fetch serves everyone).
create table if not exists competitors (
  id bigserial primary key,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  username text not null,
  ig_user_id text,                      -- own connected account it is compared with (optional)
  notes text not null default '',
  added_by text not null default '',
  added_at timestamptz not null default now(),
  unique (workspace_id, username)
);
create table if not exists competitor_daily (
  username text not null,
  date date not null,                   -- IST day
  followers integer, follows integer, media_count integer,
  er_median real, views_median integer, posts_per_week real, reel_share real, sponsored_share real,
  name text, biography text, picture text,
  at timestamptz not null default now(),
  primary key (username, date)
);
create table if not exists competitor_posts (
  username text not null,
  media_id text not null,
  posted_at timestamptz not null,
  kind text, likes integer, comments integer, views integer, er real,
  sponsored boolean not null default false,
  mentions jsonb not null default '[]',
  caption text, url text, thumb text,
  first_seen timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (username, media_id)
);
create index if not exists competitor_posts_time on competitor_posts(username, posted_at desc);
create table if not exists alerts (
  id bigserial primary key,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  module text not null,                 -- competitors | ...
  kind text not null,                   -- post_spike | follower_spike | collab
  subject text not null,                -- e.g. competitor username
  ref text not null,                    -- media id or date: one alert per thing
  title text not null,
  body text not null default '',
  data jsonb,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (workspace_id, kind, ref)
);
create index if not exists alerts_ws on alerts(workspace_id, created_at desc);
alter table competitors enable row level security;
alter table competitor_daily enable row level security;
alter table competitor_posts enable row level security;
alter table alerts enable row level security;
