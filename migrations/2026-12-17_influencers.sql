-- Module 3: influencer marketing per workspace. Creator raw data stays in the shared `creators` cache (engine.py),
-- but a workspace only sees creators it looked up (inf_lookups). Old global tables (lists, pipeline, campaigns) stay
-- for the old studio app; their rows are copied into workspace 1 below.
create table if not exists inf_lookups (
  workspace_id bigint not null references workspaces(id) on delete cascade,
  username text not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),   -- last lookup/refresh/open by this workspace (retention clock)
  source text not null default 'lookup',
  primary key (workspace_id, username)
);
create index if not exists inf_lookups_user on inf_lookups(username);
create table if not exists inf_usage (           -- monthly lookup quota (INFLUENCER_LOOKUPS_MONTHLY)
  workspace_id bigint not null references workspaces(id) on delete cascade,
  month text not null,                          -- YYYY-MM (IST)
  lookups integer not null default 0,
  primary key (workspace_id, month)
);
create table if not exists inf_lists (
  id bigserial primary key,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  name text not null, client text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists inf_list_items (
  list_id bigint not null references inf_lists(id) on delete cascade,
  username text not null, note text not null default '',
  added_at timestamptz not null default now(),
  primary key (list_id, username)
);
create table if not exists inf_pipeline (
  workspace_id bigint not null references workspaces(id) on delete cascade,
  username text not null,
  stage text not null default 'shortlisted',
  email text not null default '', phone text not null default '', rate numeric, notes text not null default '',
  updated_at timestamptz not null default now(),
  primary key (workspace_id, username)
);
create table if not exists inf_campaigns (
  id bigserial primary key,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  name text not null, client text not null default '', brand text not null default '',   -- brand = Instagram handle creators tag
  budget numeric, starts date, ends date, goal text not null default '', brief text not null default '',
  hashtags text not null default '',            -- campaign hashtag(s) that also count as a match
  created_at timestamptz not null default now()
);
create table if not exists inf_deliverables (
  id bigserial primary key,
  campaign_id bigint not null references inf_campaigns(id) on delete cascade,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  username text not null,
  kind text not null default 'reel',            -- reel | carousel | photo | story
  due date,
  fee numeric,
  status text not null default 'planned',       -- planned | posted | cancelled
  url text, shortcode text, media_id text, posted_at timestamptz,
  matched_by text not null default '',          -- auto | manual
  likes integer, comments integer, views integer, stats_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists inf_deliverables_campaign on inf_deliverables(campaign_id);
create table if not exists creator_removals (     -- creator asked to be removed (Meta Platform Terms 3.d)
  id bigserial primary key,
  username text not null,
  email text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create table if not exists blocked_creators (     -- never looked up again
  username text primary key,
  reason text not null default '',
  at timestamptz not null default now()
);

alter table inf_lookups enable row level security;
alter table inf_usage enable row level security;
alter table inf_lists enable row level security;
alter table inf_list_items enable row level security;
alter table inf_pipeline enable row level security;
alter table inf_campaigns enable row level security;
alter table inf_deliverables enable row level security;
alter table creator_removals enable row level security;
alter table blocked_creators enable row level security;

-- One-time copy of the existing (global) data into workspace 1.
insert into inf_lookups (workspace_id, username, first_at, last_at, source)
  select 1, username, coalesce(nullif(fetched_at, '')::timestamptz, now()), coalesce(nullif(fetched_at, '')::timestamptz, now()), 'import'
  from creators on conflict do nothing;
do $$
declare r record; nid bigint;
begin
  if not exists (select 1 from inf_lists where workspace_id = 1) then
    for r in select * from lists loop
      insert into inf_lists (workspace_id, name, client, created_at)
        values (1, r.name, coalesce(r.client, ''), coalesce(nullif(r.created, '')::timestamptz, now())) returning id into nid;
      insert into inf_list_items (list_id, username, note, added_at)
        select nid, username, coalesce(note, ''), coalesce(nullif(added, '')::timestamptz, now()) from list_items where list_id = r.id;
    end loop;
  end if;
  if not exists (select 1 from inf_campaigns where workspace_id = 1) then
    for r in select * from campaigns loop
      insert into inf_campaigns (workspace_id, name, client, brand, budget, created_at)
        values (1, r.name, coalesce(r.client, ''), coalesce(r.brand, ''), r.budget, coalesce(nullif(r.created, '')::timestamptz, now())) returning id into nid;
      insert into inf_deliverables (campaign_id, workspace_id, username, kind, fee, status, url, shortcode, matched_by)
        select nid, 1, username, 'reel', cost, 'posted', url, shortcode, 'manual' from campaign_posts where campaign_id = r.id;
    end loop;
  end if;
end $$;
insert into inf_pipeline (workspace_id, username, stage, email, phone, rate, notes)
  select 1, username, coalesce(stage, 'shortlisted'), coalesce(email, ''), coalesce(phone, ''), rate, coalesce(notes, '') from pipeline
  on conflict do nothing;
-- Numbers for copied deliverables come from the latest old snapshot.
update inf_deliverables d set likes = s.likes, comments = s.comments, views = s.views, stats_at = nullif(s.at, '')::timestamptz
from (select distinct on (shortcode) shortcode, at, likes, comments, views from post_snapshots order by shortcode, at desc) s
where d.shortcode = s.shortcode and d.likes is null and d.matched_by = 'manual';
