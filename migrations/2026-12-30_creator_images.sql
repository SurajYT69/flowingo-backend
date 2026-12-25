-- Our own small copies of creators' pictures. Date: 2026-12-30.
-- Instagram's picture links die after some days and Vercel's disk is emptied, so without this the pictures of saved creators go missing.
-- Safe to run twice. Only adds. Run BEFORE the deploy: creator removal and the retention job delete from this table.
-- RLS on with no policies = API closed, same as every other table (the server connects directly).
create table if not exists creator_images (
  username text not null,
  key text not null,                           -- the picture's own name in Instagram's link (hash of the path; server and signature change)
  kind text not null check (kind in ('face', 'post')),
  jpeg bytea not null,                         -- drawn again by us: at most 320 px wide
  saved_at timestamptz not null default now(),
  primary key (username, key)
);
create index if not exists creator_images_key on creator_images(key);
alter table creator_images alter column jpeg set storage external;   -- a JPEG is compressed already: Postgres need not try again
alter table creator_images enable row level security;
-- Removed with the creator: influencers.remove_creator and the 90-day retention (DATA_TABLES).
