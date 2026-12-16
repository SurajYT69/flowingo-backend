"""Flowingo modules: each one is a Flask blueprint in its own file. Add a module = add a file + list it here.
Foundation: auth (login, workspaces, invites), connections (Instagram Login), webhooks (Meta events + data deletion).
"""
from . import auth, connections, webhooks

BLUEPRINTS = [auth.bp, connections.bp, webhooks.bp]
# Paths that work without a login: Meta calls these, or the browser lands on them from Instagram.
PUBLIC = ('/api/public/', '/api/login', '/api/connect/instagram/callback', '/api/meta/', '/webhooks/')
MODULES = ['metrics', 'competitors', 'influencers', 'planner', 'automation']


def register(app):
    for bp in BLUEPRINTS:
        app.register_blueprint(bp)
