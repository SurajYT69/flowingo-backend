-- Creator removal needs proof of ownership (code in bio) before anything is deleted (security audit 2026-12-17).
alter table creator_removals add column if not exists code text;
alter table creator_removals add column if not exists token text;
alter table creator_removals add column if not exists ip text;
alter table creator_removals add column if not exists status text not null default 'pending';   -- pending | done
alter table creator_removals add column if not exists attempts integer not null default 0;
alter table creator_removals add column if not exists verified_by text;
update creator_removals set status = 'done' where done_at is not null;
create index if not exists creator_removals_ip on creator_removals(ip, created_at);
