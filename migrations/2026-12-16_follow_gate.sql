-- Follow gate v2 + templates: conversation state has a step (follow | contact); rules get button/reminder texts.
alter table lead_state add column if not exists step text not null default 'contact';
alter table automations add column if not exists follow_button_text text;
alter table automations add column if not exists not_following_text text;
alter table automations add column if not exists template text;
alter table dm_log add column if not exists body jsonb;  -- message body, so stuck sends can be resent
-- Opener: first private reply is a button that opens the conversation (one private reply per comment).
alter table automations add column if not exists opener boolean not null default true;
alter table automations add column if not exists opener_text text;
alter table automations add column if not exists opener_button_text text;
alter table automations add column if not exists profile_button_text text;  -- '' = no profile button on the follow gate
