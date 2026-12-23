-- "Next post" for comment rules. Add-only, safe to run twice. Run BEFORE the deploy.
-- Set = the rule waits for the first post published after this time; then the post goes into media_ids and this is cleared.
alter table automations add column if not exists next_post_since timestamptz;
