-- Phase 2: creators on the workspace API. Date: 2026-12-24. Safe to run twice. Nothing is deleted.
create table if not exists inf_creator_extra (    -- what a workspace says about a creator: own niches, linked YouTube channel
  workspace_id bigint not null references workspaces(id) on delete cascade,
  username text not null,
  niches text,                                    -- JSON list, null = automatic
  youtube text,                                   -- JSON channel numbers
  updated_at timestamptz not null default now(),
  primary key (workspace_id, username)
);
create index if not exists inf_creator_extra_user on inf_creator_extra(username);
alter table inf_creator_extra enable row level security;

alter table inf_deliverables add column if not exists disclosure text;  -- #ad check of the live caption, kept after the post leaves the newest 25

-- Last sync from the old global tables (the old screens wrote there until this release). Old rows stay where they are.
insert into inf_lookups (workspace_id, username, first_at, last_at, source)   -- added by the old screen: in nobody's workspace yet
  select 1, c.username, coalesce(nullif(c.fetched_at, '')::timestamptz, now()), coalesce(nullif(c.fetched_at, '')::timestamptz, now()), 'import'
  from creators c where not exists (select 1 from inf_lookups l where l.username = c.username) on conflict do nothing;

insert into inf_lists (workspace_id, name, client, created_at)
  select 1, l.name, coalesce(l.client, ''), coalesce(nullif(l.created, '')::timestamptz, now()) from lists l
  where not exists (select 1 from inf_lists n where n.workspace_id = 1 and n.name = l.name and (nullif(l.created, '') is null or n.created_at = l.created::timestamptz));
insert into inf_list_items (list_id, username, note, added_at)
  select n.id, i.username, coalesce(i.note, ''), coalesce(nullif(i.added, '')::timestamptz, now())
  from list_items i join lists l on l.id = i.list_id
  join inf_lists n on n.workspace_id = 1 and n.name = l.name and (nullif(l.created, '') is null or n.created_at = l.created::timestamptz)
  on conflict do nothing;

insert into inf_pipeline (workspace_id, username, stage, email, phone, rate, notes, updated_at)
  select 1, username, coalesce(stage, 'shortlisted'), coalesce(email, ''), coalesce(phone, ''), rate, coalesce(notes, ''), coalesce(nullif(updated, '')::timestamptz, now())
  from pipeline on conflict do nothing;
update inf_pipeline x set stage = coalesce(p.stage, x.stage), email = coalesce(p.email, x.email), phone = coalesce(p.phone, x.phone),
  rate = coalesce(p.rate, x.rate), notes = coalesce(p.notes, x.notes), updated_at = p.updated::timestamptz
  from pipeline p where x.workspace_id = 1 and x.username = p.username and nullif(p.updated, '')::timestamptz > x.updated_at;   -- the newer edit wins

insert into inf_campaigns (workspace_id, name, client, brand, budget, created_at)
  select 1, c.name, coalesce(c.client, ''), coalesce(c.brand, ''), c.budget, coalesce(nullif(c.created, '')::timestamptz, now()) from campaigns c
  where not exists (select 1 from inf_campaigns n where n.workspace_id = 1 and n.name = c.name and (nullif(c.created, '') is null or n.created_at = c.created::timestamptz));
insert into inf_deliverables (campaign_id, workspace_id, username, kind, fee, status, url, shortcode, matched_by)
  select n.id, 1, p.username, 'reel', p.cost, 'posted', p.url, p.shortcode, 'manual'
  from campaign_posts p join campaigns c on c.id = p.campaign_id
  join inf_campaigns n on n.workspace_id = 1 and n.name = c.name and (nullif(c.created, '') is null or n.created_at = c.created::timestamptz)
  where not exists (select 1 from inf_deliverables d where d.campaign_id = n.id and d.shortcode = p.shortcode);

insert into inf_creator_extra (workspace_id, username, niches) select 1, username, niches from niche_overrides on conflict do nothing;
insert into inf_creator_extra (workspace_id, username, youtube) select 1, username, data from youtube
  on conflict (workspace_id, username) do update set youtube = coalesce(inf_creator_extra.youtube, excluded.youtube);
