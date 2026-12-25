-- Pictures of planned posts, so a client sees what they approve. Date: 2026-12-29.
-- Also remembers whether Instagram lets us into the messages of an account (two columns at the end).
-- Safe to run twice. Only adds. Run BEFORE the deploy: the planner list, Home and Messages read what is new here.
-- RLS on with no policies = API closed, same as every other table (the server connects directly).
create table if not exists post_pictures (
  item_id bigint primary key references plan_items(id) on delete cascade,   -- one picture per post; deleting the post deletes it
  workspace_id bigint not null references workspaces(id) on delete cascade,
  jpeg bytea not null,                         -- drawn again by us on upload: at most 720 px wide, no camera or place data
  width integer not null,
  height integer not null,
  updated_at timestamptz not null default now()   -- part of the picture's address, so a new picture is never hidden by an old copy
);
create index if not exists post_pictures_ws on post_pictures(workspace_id);
alter table post_pictures alter column jpeg set storage external;   -- a JPEG is compressed already: Postgres need not try again
alter table post_pictures enable row level security;
-- The daily job planner.pictures deletes a picture 60 days after the post's date.

-- Two small indexes for what Home asks every minute. Measured on 20,000 chats, 100,000 history lines and 62 teams:
-- who is waiting 8.8 -> 0.6 ms, what a client wrote 15.2 -> 0.2 ms (before, it read the history of every team).
create index if not exists contacts_inbound on contacts(workspace_id, ig_user_id, last_inbound_at desc) where last_inbound_at is not null;
create index if not exists plan_comments_words on plan_comments(workspace_id, created_at desc) where kind = 'comment';

-- Our last look at the switch "Allow access to messages" in the Instagram app (connections.look).
alter table ig_accounts add column if not exists messages_on boolean;              -- null = Instagram never gave a clear answer
alter table ig_accounts add column if not exists messages_checked_at timestamptz;  -- of the last clear answer
