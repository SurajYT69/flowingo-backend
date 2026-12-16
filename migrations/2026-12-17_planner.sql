-- Module 4: content planner (per workspace). Never posts: items are matched to live posts saved by metrics jobs.
create table if not exists plan_items (
  id bigserial primary key,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  ig_user_id text,                              -- connected account it is for (null = not decided yet)
  date date not null,                           -- IST day it should go live
  time_ist text not null default '',            -- optional 'HH:MM'
  format text not null default 'reel',          -- reel | carousel | photo | story
  status text not null default 'idea',          -- idea | draft | in_review | changes | approved | posted | skipped
  title text not null default '',
  pillar text not null default '',              -- content pillar / theme
  occasion text not null default '',            -- festival, sale, launch
  hook text not null default '',
  caption text not null default '',
  hashtags text not null default '',
  cta text not null default '',
  brief text not null default '',               -- shot list / visual brief
  notes text not null default '',
  assignee text not null default '',            -- member email
  created_by text not null default '',
  approved_by text, approved_at timestamptz,
  media_id text, permalink text, posted_at timestamptz,   -- filled when matched to a live post
  ai jsonb,                                     -- last AI draft (hooks, caption, hashtags, cta)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plan_items_ws_date on plan_items(workspace_id, date);
create unique index if not exists plan_items_media on plan_items(workspace_id, media_id) where media_id is not null;

create table if not exists plan_comments (
  id bigserial primary key,
  item_id bigint not null references plan_items(id) on delete cascade,
  workspace_id bigint not null references workspaces(id) on delete cascade,
  author text not null default '',
  author_name text not null default '',
  kind text not null default 'comment',         -- comment | status (status changes are logged here too)
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists plan_comments_item on plan_comments(item_id, id);

create table if not exists ai_usage (          -- daily Gemini call count per workspace (quota)
  workspace_id bigint not null references workspaces(id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  primary key (workspace_id, day)
);

alter table plan_items enable row level security;
alter table plan_comments enable row level security;
alter table ai_usage enable row level security;
