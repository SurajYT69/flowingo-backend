-- Follow gate v2 + templates: conversation state has a step (follow | contact); rules get button/reminder texts.
alter table lead_state add column if not exists step text not null default 'contact';
alter table automations add column if not exists follow_button_text text;
alter table automations add column if not exists not_following_text text;
alter table automations add column if not exists template text;
