"""Flowingo modules: each one is a Flask blueprint in its own file. Add a module = add a file + list it here.
Foundation: auth (login, workspaces, invites), connections (Unified login), webhooks (Meta events + data deletion),
legal (/privacy, /terms, /data-deletion), jobs (pg_cron -> /api/jobs/run). Modules: metrics, competitors, influencers, planner, automation.
"""
from . import attention, audits, auth, automation, bio, brand, clients, collab, competitors, connections, inbox, influencers, jobs, legal, mcp_oauth, metrics, moderation, optin, planner, reports, splits, tracking, webhooks

BLUEPRINTS = [auth.bp, connections.bp, webhooks.bp, legal.bp, jobs.bp, metrics.bp, competitors.bp, influencers.bp, planner.bp, automation.bp, inbox.bp, moderation.bp, optin.bp, mcp_oauth.bp, attention.bp, tracking.bp, splits.bp, audits.bp, reports.bp, brand.bp, collab.bp, bio.bp, clients.bp]
# Paths that work without a login: Meta calls these, or the browser lands on them from Instagram / OAuth.
# The sign-in calls too: they set, renew and clear the login itself, also after it has run out.
PUBLIC = ('/api/public/', '/ai-privacy', '/creator-removal', '/creator-opt-in', '/.well-known/', '/oauth/', '/api/login', '/api/logout',
          '/api/auth/session', '/api/auth/refresh', '/api/jobs/run', '/api/connect/instagram/callback', '/api/meta/', '/webhooks/')
MODULES = ['metrics', 'competitors', 'influencers', 'planner', 'automation']


def register(app):
    for bp in BLUEPRINTS:
        app.register_blueprint(bp)
