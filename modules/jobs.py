"""Background jobs. Supabase pg_cron calls POST /api/jobs/run every 5 minutes (header X-Cron-Secret = CRON_SECRET);
each task runs when its interval has passed (job_runs keeps the last run). Work is bounded so a call stays well
under Vercel's time limit; leftovers wait for the next tick.

Tasks:  metrics.daily     02:00 IST onwards, once a day: yesterday's numbers for every connected account
        metrics.posts     every 6 h: post insights (posts until 30 days old) + one saved reading per post per day
        metrics.stories   every 3 h: archive live Story insights before 24 h expiry
        metrics.audience  weekly: follower demographics
        connections.check daily: mark accounts whose access ended, keep names and photos fresh
        automation.events every tick, before everything else (a second cron line may call only this one every minute): unprocessed webhook events + queued DMs
        automation.sweep  every tick: missed comments on posts with comment rules
        competitors.refresh hourly: tracked handles older than 12 h (max 15 per tick) + spike/collab alerts
        influencers.campaigns every 6 h: find creators' campaign posts + refresh their numbers (max 20 creators)
        influencers.retention daily: drop lookups unused 90 days, delete creator data nothing keeps
        creators.photos   hourly: own copies of creators' pictures that a lookup could not save (max 12 s per tick)
        inbox.retention   daily: delete stored chats and flagged comments older than 90 days, raw events older than 30
        bio.posts         every 6 h: own small copies of the newest posts' pictures for published link-in-bio pages
        collab.cleanup    daily: old Insights screenshots and flood counters
        planner.match     hourly: planned items -> live posts saved by metrics.posts (marks them posted)
        planner.pictures  daily: delete the pictures of planned posts 60 days after the post's date
Run locally: python -m modules.jobs run [task]
"""
import hmac, sys, time, traceback
from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request
from .common import env, row, rows, run

bp = Blueprint('jobs', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
BUDGET_S = 40  # Vercel stops us at 60: stop starting new work after this many seconds


def accounts():
    return rows("select workspace_id, ig_user_id, username from ig_accounts where status = 'active' order by workspace_id, connected_at")


def t_daily():
    from . import metrics
    day = datetime.now(IST).date() - timedelta(days=1)
    done = {(r['workspace_id'], r['ig_user_id']) for r in rows('select workspace_id, ig_user_id from account_daily where date = ?', (day,))}
    out = []
    for a in accounts():
        if (a['workspace_id'], a['ig_user_id']) in done:
            continue
        ok, err = metrics.snapshot_day(a['workspace_id'], a['ig_user_id'], day)
        out.append(f"{a['username']}:{'ok' if ok else err}")
    return out


def t_posts():
    from . import metrics
    return [f"{a['username']}:{metrics.refresh_posts(a['workspace_id'], a['ig_user_id'])}" for a in accounts()]


def t_stories():
    from . import metrics
    return [f"{a['username']}:{metrics.refresh_stories(a['workspace_id'], a['ig_user_id'])}" for a in accounts()]


def t_audience():
    from . import metrics
    return [f"{a['username']}:{metrics.snapshot_audience(a['workspace_id'], a['ig_user_id'])}" for a in accounts()]


def t_check():
    from . import connections
    return [f'{u}:{s}' for u, s in connections.check_all()]


def t_auto_events():
    from . import automation
    automation.reopen_interrupted()
    return [f'{i}:{n}' for i, n in automation.process_pending(limit=50, seconds=12)] + automation.follow_looks(6) + automation.send_queued(seconds=12)


def t_sweep():
    from . import automation
    return [f'{i}:{n}' for i, n in automation.sweep(seconds=12)]


def t_competitors():
    from . import competitors
    return competitors.refresh_due()


def t_comp_weekly():
    from . import competitors
    return competitors.weekly_alerts()


def t_inf_campaigns():
    from . import influencers
    return influencers.campaigns_tick()


def t_inf_retention():
    from . import influencers
    return influencers.retention()


def t_creator_photos():
    from . import photos
    return photos.catch_up()


def t_inbox_retention():
    from . import inbox
    return inbox.retention()


def t_bio_posts():
    from . import bio
    return bio.refresh_all()


def t_collab_cleanup():
    from . import collab
    return collab.cleanup()


def t_plan_match():
    from . import planner
    return [f'{u}:{n}' for u, n in planner.match_all()]


def t_plan_pictures():
    from . import planner
    return planner.drop_pictures()


def monday_morning():
    now = datetime.now(IST)
    return now.weekday() == 0 and now.hour >= 8


def after_2am():
    return datetime.now(IST).hour >= 2


# name: (function, minimum hours between runs, extra condition)
TASKS = {
    # Answers to people come first: a slow statistics task must never hold them up.
    'automation.events': (t_auto_events, 0.01, None),   # every tick: leftover webhook events, second look at new follows, queued sends
    'automation.sweep': (t_sweep, 0.05, None),          # every tick: missed comments (72 h, max 30 per account)
    'metrics.daily': (t_daily, 20, after_2am),
    'metrics.posts': (t_posts, 6, None),
    'metrics.stories': (t_stories, 3, None),
    'metrics.audience': (t_audience, 24 * 7, None),
    'connections.check': (t_check, 24, None),
    'competitors.refresh': (t_competitors, 1, None),
    'competitors.weekly': (t_comp_weekly, 20, monday_morning),  # last week's summary as one alert
    'influencers.campaigns': (t_inf_campaigns, 6, None),
    'influencers.retention': (t_inf_retention, 24, after_2am),
    'creators.photos': (t_creator_photos, 1, None),     # while Instagram's links still live
    'inbox.retention': (t_inbox_retention, 24, after_2am),
    'bio.posts': (t_bio_posts, 6, None),                # after metrics.posts: image links are fresh then
    'collab.cleanup': (t_collab_cleanup, 24, after_2am),
    'planner.match': (t_plan_match, 1, None),           # after metrics.posts in the same tick
    'planner.pictures': (t_plan_pictures, 24, after_2am),
}


def due(name):
    _, hours, cond = TASKS[name]
    last = row('select last_at from job_runs where name = ?', (name,))
    if cond and not cond():
        return False
    return not last or not last['last_at'] or last['last_at'] < datetime.now(timezone.utc) - timedelta(hours=hours)


def run_task(name):
    fn = TASKS[name][0]
    try:
        note, ok = fn(), True
    except Exception as e:
        note, ok = [f'{type(e).__name__}: {e}', traceback.format_exc()[-500:]], False
    run('insert into job_runs (name, last_at, last_ok, last_note) values (?, now(), ?, ?) on conflict (name) do update set '
        'last_at = excluded.last_at, last_ok = excluded.last_ok, last_note = excluded.last_note', (name, ok, '; '.join(map(str, note))[:2000]))
    return {'task': name, 'ok': ok, 'note': note}


def tick(only=None):
    start, out = time.time(), []
    for name in ([only] if only else TASKS):
        if time.time() - start > BUDGET_S:
            break
        if only or due(name):
            out.append(run_task(name))
    return out


@bp.post('/api/jobs/run')
def run_endpoint():
    want, got = env('CRON_SECRET'), request.headers.get('X-Cron-Secret', '')
    if not want or not hmac.compare_digest(got.encode(), want.encode()):
        return jsonify(error='forbidden'), 403
    only = request.args.get('task')
    if only and only not in TASKS:
        return jsonify(error='unknown task'), 400
    return {'ran': tick(only), 'at': datetime.now(timezone.utc).isoformat()}


@bp.get('/api/jobs/status')
def status():
    return {'tasks': rows('select name, last_at, last_ok, left(last_note, 300) as last_note from job_runs order by name')}


if __name__ == '__main__':
    if sys.argv[1:2] == ['run']:
        for r in tick(sys.argv[2] if len(sys.argv) > 2 else None):
            print(r['task'], 'ok' if r['ok'] else 'FAILED', r['note'])
    else:
        print('usage: python -m modules.jobs run [task]')
